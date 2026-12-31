import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { addWantedMovie, dropWantedMovie, getWantedMovies } from '../../../services/moviesWanted';
import { fetchTmdbMoviePreview } from '../../../services/tmdbMovies';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const isId = (id: unknown): id is number => Number.isInteger(id) && (id as number) > 0;

/** GET /api/movies/wanted — las películas por ver, primero la última agregada. */
export const GET: APIRoute = async () => json(await getWantedMovies(env.DB));

/** POST /api/movies/wanted — `{ tmdb_id }`. Mandarla dos veces no cambia nada. */
export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => null) as { tmdb_id?: unknown } | null;
  if (!isId(body?.tmdb_id)) return json({ error: 'tmdb_id debe ser un número mayor que 0' }, 400);
  const movie = await fetchTmdbMoviePreview(body.tmdb_id);
  if (!movie) return json({ error: 'TMDB no devolvió los datos de la película' }, 502);
  await addWantedMovie(env.DB, movie);
  return json(movie, 201);
};

/** DELETE /api/movies/wanted?tmdb_id=<id> — la saca de la lista. */
export const DELETE: APIRoute = async ({ url }) => {
  const id = Number(url.searchParams.get('tmdb_id'));
  if (!isId(id)) return json({ error: 'tmdb_id debe ser un número mayor que 0' }, 400);
  return await dropWantedMovie(env.DB, id) ? json({ ok: true }) : json({ error: 'Esa película no estaba por ver' }, 404);
};
