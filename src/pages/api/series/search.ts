import type { APIRoute } from 'astro';
import { searchTmdbShows } from '../../../services/tmdbSeries';
import { cleanSearchTerm } from '../../../utils/tmdbSearch';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** GET /api/series/search?q=<título> — igual que /api/movies/search, para series. */
export const GET: APIRoute = async ({ url }) => {
  const term = cleanSearchTerm(url.searchParams.get('q'));
  if (!term) return json({ error: 'Escribe el título de la serie' }, 400);

  const results = await searchTmdbShows(term);
  return results ? json(results) : json({ error: 'TMDB no respondió' }, 502);
};
