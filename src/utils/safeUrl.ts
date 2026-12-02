/** Permite doar imagini data:image/* (base64) sau https:. Previne javascript:/data:text/html în window.open și href/src. */
export function isSafeImageUrl(u: unknown): u is string {
  return (
    typeof u === 'string' &&
    /^(data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+|https:\/\/[^\s"'<>]+)$/i.test(u)
  );
}

/** Deschide o imagine într-o filă nouă doar dacă URL-ul e sigur. */
export function openImageSafely(u: unknown): void {
  if (!isSafeImageUrl(u)) return;
  if (u.startsWith('data:')) {
    // Browserele blochează navigarea top-level către data: URL — deschidem un Blob URL.
    try {
      const [meta, b64] = u.split(';base64,');
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: meta.replace('data:', '') }));
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch {
      /* imagine coruptă: nu deschidem nimic */
    }
    return;
  }
  window.open(u, '_blank', 'noopener,noreferrer');
}

/** Returnează URL-ul doar dacă e http(s); altfel "#" (blochează javascript:, data:, vbscript:). */
export function safeHref(u: unknown): string {
  if (typeof u !== 'string') return '#';
  try {
    const parsed = new URL(u.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

/** Neutralizează injecția de formule în CSV/Excel (celule care încep cu = + - @ tab/CR). */
export function csvSafe(v: unknown): string {
  const s = String(v ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
