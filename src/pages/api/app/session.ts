import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { isValidAppKey } from '../../../utils/writeGuard';

export const prerender = false;

/**
 * GET /api/app/session — lets the Windows app check its key without changing
 * anything. 200 when the key is valid, 403 otherwise.
 */
export const GET: APIRoute = async ({ request }) => {
  const { APP_KEY } = env as unknown as Record<string, string | undefined>;
  const ok = isValidAppKey(request.headers.get('Authorization'), APP_KEY);
  return new Response(JSON.stringify(ok ? { ok } : { error: 'Clave de la app inválida' }), {
    status: ok ? 200 : 403,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
