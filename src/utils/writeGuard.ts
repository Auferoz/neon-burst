/**
 * Pure rules for who may change data, used by src/middleware.ts. No
 * astro/cloudflare imports so it can run under plain Vitest.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const OPEN_PATHS = new Set(['/api/streaming/unlock', '/api/streaming/lock']);
const MIN_KEY_LENGTH = 32;

/** Tells the browser that the refusal is solved by typing the PIN. */
export const PIN_REQUIRED = 'pin_required';

/**
 * True for every request that changes data. It goes by method and not by
 * `/api/` prefix, so an oddly encoded path cannot slip past it.
 */
export function isWrite(method: string, pathname: string): boolean {
  return !SAFE_METHODS.has(method.toUpperCase()) && !OPEN_PATHS.has(pathname);
}

/**
 * What the Windows app may change with its key: games, movies and series, with
 * their scores, days, episodes and repeats, the movies to watch, and what it
 * shares between computers. It also opens its new versions. Everything else
 * needs the PIN.
 */
export function appKeyCovers(pathname: string): boolean {
  return /^\/api\/(games(\/\d+)?|movies(\/(\d+|days|wanted|score\/\d+))?|series(\/(\d+|episodes|rewatches\/\d+|score\/[\w-]+))?|app\/(state|release(\/download)?))$/.test(pathname);
}

/** `expected` is the APP_KEY secret; missing or short means no key is valid. */
export function isValidAppKey(authorization: string | null, expected: string | undefined): boolean {
  if (!expected || expected.length < MIN_KEY_LENGTH) return false;
  if (!authorization?.startsWith('Bearer ')) return false;
  return timingSafeEqual(authorization.slice('Bearer '.length), expected);
}

/**
 * Compares the whole string every time, so the response time does not reveal
 * how many leading characters were right. The length does leak; both the PIN
 * and the key have a known one.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) return false;

  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) diff |= aBytes[i]! ^ bBytes[i]!;
  return diff === 0;
}
