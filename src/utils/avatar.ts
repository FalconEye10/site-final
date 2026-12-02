/**
 * Avatar local pentru membrii fără fotografie: SVG cu inițiale, generat în browser.
 * Nu face nicio cerere de rețea (înainte, numele membrilor erau trimise către ui-avatars.com).
 */
export function fallbackAvatar(name: string | undefined | null): string {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  const initials = ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#101D34"/>` +
    `<text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-family="Georgia,serif" font-size="26" fill="#FAF5E9">${initials.replace(/[<>&"']/g, '')}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Ignoră avatarele salvate anterior ca URL către ui-avatars.com (serviciu terț). */
export function cleanAvatar(url: unknown): string {
  const s = typeof url === 'string' ? url : '';
  return /ui-avatars\.com/i.test(s) ? '' : s;
}
