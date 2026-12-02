import { createClient } from '@supabase/supabase-js';

// ------------------------------------------------------------------------------
// Secrete DOAR din variabilele de mediu Cloudflare (wrangler secret put ...):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_JWT_SECRET (secretul legacy HS256,
//   același cu cel din private.app_secrets), VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// Nu mai există valori implicite în cod.
// ------------------------------------------------------------------------------
const MAX_TARGETS = 200;
// Doar furnizorii oficiali de Web Push (previne SSRF prin endpoint-uri puse de utilizatori)
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com)$/i;

// Acceptă doar căi din aplicație; /\evil.com, /\t/evil.com etc. sunt normalizate de parser și respinse
function safePath(u) {
  if (typeof u !== 'string' || u.length > 200) return '/#dashboard';
  try {
    const base = 'https://app.invalid';
    const x = new URL(u, base);
    return x.origin === base ? x.pathname + x.search + x.hash : '/#dashboard';
  } catch {
    return '/#dashboard';
  }
}

function base64UrlToUint8Array(base64Url) {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function uint8ArrayToBase64Url(uint8Array) {
  let binary = '';
  for (let i = 0; i < uint8Array.byteLength; i++) {
    binary += String.fromCharCode(uint8Array[i]);
  }
  return btoa(binary)
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function getJwkFromRawKeys(publicKeyBase64Url, privateKeyBase64Url) {
  const rawPub = base64UrlToUint8Array(publicKeyBase64Url);
  const x = uint8ArrayToBase64Url(rawPub.slice(1, 33));
  const y = uint8ArrayToBase64Url(rawPub.slice(33, 65));

  return {
    kty: 'EC',
    crv: 'P-256',
    x,
    y,
    d: privateKeyBase64Url,
  };
}

async function createVapidJwt(audience, env) {
  const privKey = env.VAPID_PRIVATE_KEY;
  const pubKey = env.VAPID_PUBLIC_KEY;
  const header = { alg: 'ES256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    aud: audience,
    exp: now + 12 * 3600,
    sub: env.VAPID_SUBJECT || 'mailto:admin@example.invalid',
  };

  const encHeader = uint8ArrayToBase64Url(new TextEncoder().encode(JSON.stringify(header)));
  const encPayload = uint8ArrayToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const unsignedToken = `${encHeader}.${encPayload}`;

  const jwk = getJwkFromRawKeys(pubKey, privKey);
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new TextEncoder().encode(unsignedToken)
  );

  const encSignature = uint8ArrayToBase64Url(new Uint8Array(signature));
  return `${unsignedToken}.${encSignature}`;
}

async function hmacSha256(key, data) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, data));
}

async function hkdfExtract(salt, ikm) {
  return hmacSha256(salt, ikm);
}

async function hkdfExpand(prk, info, length) {
  const infoWithCounter = new Uint8Array(info.length + 1);
  infoWithCounter.set(info, 0);
  infoWithCounter[info.length] = 1;
  const hmac = await hmacSha256(prk, infoWithCounter);
  return hmac.slice(0, length);
}

function concatUint8Arrays(arrays) {
  const totalLength = arrays.reduce((acc, a) => acc + a.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

async function encryptPayload(subscription, payloadText) {
  const clientPublicKeyRaw = base64UrlToUint8Array(subscription.p256dh);
  const clientAuthSecret = base64UrlToUint8Array(subscription.auth);

  const localKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const localPublicKeyRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', localKeyPair.publicKey)
  );

  const clientPublicKey = await crypto.subtle.importKey(
    'raw',
    clientPublicKeyRaw,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: clientPublicKey },
      localKeyPair.privateKey,
      256
    )
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  const keyInfo = concatUint8Arrays([
    new TextEncoder().encode('WebPush: info\0'),
    clientPublicKeyRaw,
    localPublicKeyRaw,
  ]);

  const ikmPrk = await hkdfExtract(clientAuthSecret, sharedSecret);
  const ikm = await hkdfExpand(ikmPrk, keyInfo, 32);
  const prk = await hkdfExtract(salt, ikm);

  const cekInfo = new TextEncoder().encode('Content-Encoding: aes128gcm\0');
  const nonceInfo = new TextEncoder().encode('Content-Encoding: nonce\0');

  const cek = await hkdfExpand(prk, cekInfo, 16);
  const nonce = await hkdfExpand(prk, nonceInfo, 12);

  const plaintext = concatUint8Arrays([
    new TextEncoder().encode(payloadText),
    new Uint8Array([2]),
  ]);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertextWithTag = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext)
  );

  const rs = new Uint8Array([0x00, 0x00, 0x10, 0x00]);
  const idlen = new Uint8Array([localPublicKeyRaw.length]);

  return concatUint8Arrays([
    salt,
    rs,
    idlen,
    localPublicKeyRaw,
    ciphertextWithTag,
  ]);
}

async function sendWebPush(subscription, payload, env) {
  const endpointUrl = new URL(subscription.endpoint);
  const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;
  const pubKey = env.VAPID_PUBLIC_KEY;

  const jwt = await createVapidJwt(audience, env);
  const encryptedBody = await encryptPayload(subscription, JSON.stringify(payload));

  return fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      'TTL': '86400',
      'Urgency': 'high',
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      'Authorization': `vapid t=${jwt}, k=${pubKey}`,
    },
    body: encryptedBody,
    redirect: 'manual',
  });
}

// ------------------------------------------------------------------------------
// Autorizare: JWT-ul membrului emis de public.authenticate_member (HS256).
// ------------------------------------------------------------------------------
function b64urlToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function verifyMemberJwt(token, secret) {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
    if (header.alg !== 'HS256') return null;
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']
    );
    const ok = await crypto.subtle.verify(
      'HMAC', key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!ok) return null;
    const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
    if (claims.role !== 'authenticated' || !claims.member_id) return null;
    if (claims.aud !== 'authenticated' || claims.iss !== 'supabase') return null;
    if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

function jsonResponse(obj, status = 200) {
  // Același origin ca aplicația -> nu e nevoie de CORS; endpoint-ul nu e expus altor site-uri.
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function handleSendPush(request, env) {
  try {
    const supabaseUrl = env?.SUPABASE_URL;
    const supabaseKey = env?.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey || !env?.SUPABASE_JWT_SECRET || !env?.VAPID_PUBLIC_KEY || !env?.VAPID_PRIVATE_KEY) {
      return jsonResponse({ error: 'Serviciul de notificări nu este configurat.' }, 503);
    }

    const bearer = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const claims = await verifyMemberJwt(bearer, env.SUPABASE_JWT_SECRET);
    if (!claims) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const body = await request.json().catch(() => ({}));
    const { title, body: messageBody, icon, url, targetMemberId, targetMemberIds } = body;
    if (!title || typeof title !== 'string' || title.length > 200) {
      return jsonResponse({ error: 'Title is required' }, 400);
    }

    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });

    const targets = targetMemberId
      ? [String(targetMemberId)]
      : Array.isArray(targetMemberIds) ? targetMemberIds.map(String) : [];

    // Apelantul trebuie să fie în continuare membru (un cont șters nu mai poate trimite); rolul se citește din DB.
    const { data: me } = await supabase
      .from('members').select('role, "boardPosition", username').eq('id', claims.member_id).maybeSingle();
    if (!me) return jsonResponse({ error: 'Unauthorized' }, 401);
    const isBoard = Boolean(me) && (
        ['admin', 'board'].includes(String(me.role || '').toLowerCase()) ||
        String(me.boardPosition || '').trim().length > 0 ||
        ['admin', 'stan.stefan'].includes(String(me.username || '').toLowerCase())
      );
    if (targets.length === 0 && !isBoard) return jsonResponse({ error: 'Forbidden' }, 403);
    if (targets.length > MAX_TARGETS) return jsonResponse({ error: 'Prea multe destinatare' }, 400);
    // Un membru simplu poate notifica cel mult o persoană pe cerere (ex. Kudos); Board-ul fără limită
    if (!isBoard && targets.length > 1) return jsonResponse({ error: 'Forbidden' }, 403);

    let query = supabase.from('push_subscriptions').select('*');
    if (targets.length > 0) query = query.in('member_id', targets);

    const { data: subscriptions, error } = await query;
    if (error) return jsonResponse({ error: 'Eroare la citirea abonamentelor' }, 500);
    if (!subscriptions || subscriptions.length === 0) {
      return jsonResponse({ success: true, count: 0, message: 'No subscriptions found' });
    }

    // Doar căi relative din aplicație (nu URL-uri externe)
    const safeUrl = safePath(url);
    const safeIcon = icon ? safePath(icon) : '/logo.png';

    const notificationPayload = {
      title,
      body: typeof messageBody === 'string' ? messageBody.slice(0, 500) : 'Ai o nouă notificare în platformă!',
      icon: safeIcon,
      badge: '/logo.png',
      url: safeUrl,
      data: { url: safeUrl, timestamp: Date.now() },
    };

    let sent = 0;
    let failed = 0;
    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          let host;
          try { host = new URL(sub.endpoint); } catch { failed++; return; }
          if (host.protocol !== 'https:' || !PUSH_HOSTS.test(host.hostname)) { failed++; return; }
          const res = await sendWebPush(sub, notificationPayload, env);
          if (res.ok) {
            sent++;
          } else {
            failed++;
            if (res.status === 410 || res.status === 404) {
              await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
            }
          }
        } catch {
          failed++;
        }
      })
    );

    return jsonResponse({ success: true, sent, failed, total: subscriptions.length });
  } catch {
    return jsonResponse({ error: 'Eroare internă' }, 500);
  }
}

export { handleSendPush };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/send-push' || url.pathname === '/api/send-push/') {
      if (request.method === 'POST') {
        return handleSendPush(request, env);
      }
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
    }

    // Forward to Cloudflare Static Assets
    if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};
