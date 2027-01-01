/**
 * Who may use the API:
 * - /api/todo/** and /api/manga/** (reads included): PIN session, same cookie
 *   as /streaming.
 * - /api/app/state and /api/app/release/** (reads included): the Windows app's
 *   key, or the PIN session.
 * - Any other write: PIN session, or the Windows app's key where it applies.
 * - Any other read passes through untouched.
 *
 * 403 and not 401 on purpose: the Astro dev server with the Cloudflare
 * adapter turns a 401 on a POST into a 500 when proxying it (see CLAUDE.md).
 */
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { SESSION_COOKIE, isValidSessionToken } from './services/streamingAuth';
import { isPrivateApiPath } from './utils/todo/routeMatch';
import { PIN_REQUIRED, appKeyCovers, isValidAppKey, isWrite } from './utils/writeGuard';

export const onRequest = defineMiddleware(async (context, next) => {
  const { url, cookies, request } = context;
  const isPrivate = isPrivateApiPath(url.pathname);

  if (!isPrivate && !isWrite(request.method, url.pathname)) return next();

  if (appKeyCovers(url.pathname)) {
    const { APP_KEY } = env as unknown as Record<string, string | undefined>;
    if (isValidAppKey(request.headers.get('Authorization'), APP_KEY)) return next();
  }

  if (await isValidSessionToken(cookies.get(SESSION_COOKIE)?.value)) return next();

  const body = isPrivate
    ? { error: 'Sesión requerida' }
    : { error: 'Hace falta el PIN para guardar cambios', code: PIN_REQUIRED };
  return new Response(JSON.stringify(body), {
    status: 403,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
});
