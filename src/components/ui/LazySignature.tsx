import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../supabase';

type SigField = 'memberSignature' | 'treasurerSignature';

// Cache la nivel de modul: o semnătură (~10 KB) se descarcă o singură dată per sesiune.
// Se memorează DOAR răspunsurile reușite (o eroare de rețea/401 nu mai blochează semnătura până la reload).
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

async function loadSignature(paymentId: string, field: SigField): Promise<string | null> {
  const key = `${paymentId}:${field}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let p = inflight.get(key);
  if (!p) {
    p = (async () => {
      try {
        const { data, error } = await supabase.from('payments').select(field).eq('id', paymentId).maybeSingle();
        if (error) return null;
        const value = ((data as any)?.[field] as string) || '';
        cache.set(key, value);
        return value;
      } catch {
        return null;
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, p);
  }
  return p;
}

/**
 * Încarcă semnătura la cerere, doar când elementul devine vizibil (IntersectionObserver),
 * în loc de a o include în lista de plăți (≈4 MB pentru ~200 de chitanțe la fiecare reîmprospătare).
 */
export const LazySignature: React.FC<{
  paymentId: string;
  field: SigField;
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}> = ({ paymentId, field, src, alt, className, style, fallback = null }) => {
  const key = `${paymentId}:${field}`;
  const [value, setValue] = useState<string>(src || cache.get(key) || '');
  const [visible, setVisible] = useState(false);
  const holder = useRef<HTMLSpanElement | null>(null);

  // La schimbarea plății/câmpului/sursei, resetăm valoarea afișată
  useEffect(() => {
    setValue(src || cache.get(key) || '');
  }, [key, src]);

  useEffect(() => {
    if (value || visible) return;
    const el = holder.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [value, visible, key]);

  useEffect(() => {
    if (value || !visible) return;
    let alive = true;
    loadSignature(paymentId, field).then((v) => alive && v && setValue(v));
    return () => {
      alive = false;
    };
  }, [value, visible, paymentId, field]);

  if (value) return <img src={value} alt={alt} className={className} style={style} />;
  return <span ref={holder} className="inline-block min-h-[1px]">{fallback}</span>;
};
