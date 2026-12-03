/**
 * Where to go after signing in, carried as `?next=` through sign-in, Google and Welcome (the
 * join page sends people through sign-in this way). Only same-site paths are accepted, so a
 * crafted link can't bounce someone to another site after they sign in.
 */
export const RETURN_PARAM = 'next';

// Any fixed origin works: a value is safe when resolving it against one keeps that origin.
const BASE = 'https://return-to.invalid';

export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value?.startsWith('/')) return null;
  // Browsers drop tabs and newlines and read `\` as `/`, so `/<tab>/evil.com` or `/\evil.com`
  // would leave the site; parsing the way they do catches every such spelling.
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE) return null;
  return url.pathname + url.search + url.hash;
}

/** The `?next=` of the current page, read in the browser only. */
export function currentReturnTo(): string | null {
  if (typeof window === 'undefined') return null;
  return safeReturnTo(new URLSearchParams(window.location.search).get(RETURN_PARAM));
}

/** `path` with `?next=` added when there is somewhere to return to. */
export function withReturnTo(path: string, next: string | null): string {
  return next ? `${path}?${RETURN_PARAM}=${encodeURIComponent(next)}` : path;
}
