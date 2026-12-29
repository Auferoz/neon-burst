import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { fillMovieDays } from '../../../services/moviesService';
import { parseMovieDays } from '../../../utils/watchedDay';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * PUT /api/movies/days — el día en que se vieron películas que ya están en la
 * lista. Solo completa las que no tienen día: mandar dos veces lo mismo no
 * cambia nada, y nunca agrega películas ni toca su año.
 */
export const PUT: APIRoute = async ({ request }) => {
  const parsed = parseMovieDays(await request.json().catch(() => null));
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  return json({ saved: await fillMovieDays(env.DB, parsed.value) });
};
