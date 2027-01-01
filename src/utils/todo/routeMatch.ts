/**
 * Pure route match used by src/middleware.ts. No astro/cloudflare imports so
 * it can run under plain Vitest.
 */
export function isTodoApiPath(pathname: string): boolean {
  return pathname === '/api/todo' || pathname.startsWith('/api/todo/');
}

export function isMangaApiPath(pathname: string): boolean {
  return pathname === '/api/manga' || pathname.startsWith('/api/manga/');
}

/** What the Windows app shares between computers, and its new versions. Not its key check. */
export function isAppDataApiPath(pathname: string): boolean {
  return /^\/api\/app\/(state|release)(\/|$)/.test(pathname);
}

/** An encoded letter or a doubled slash must not turn a private path into a public one. */
function plain(pathname: string): string {
  try {
    return decodeURIComponent(pathname).replace(/\/{2,}/g, '/');
  } catch {
    return pathname;
  }
}

/** API routes whose reads are private too: the shared PIN session (same cookie as /streaming), or the app's key where it applies. */
export function isPrivateApiPath(pathname: string): boolean {
  const path = plain(pathname);
  return isTodoApiPath(path) || isMangaApiPath(path) || isAppDataApiPath(path);
}
