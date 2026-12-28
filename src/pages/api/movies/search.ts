import type { APIRoute } from 'astro';
import { searchTmdbMovies } from '../../../services/tmdbMovies';
import { cleanSearchTerm } from '../../../utils/tmdbSearch';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * GET /api/movies/search?q=<título> — resultados de TMDB para elegir uno.
 * Sin coincidencias devuelve `[]`, no 404: así la app distingue "no hay
 * resultados" de una web que todavía no tiene este endpoint.
 */
export const GET: APIRoute = async ({ url }) => {
  const term = cleanSearchTerm(url.searchParams.get('q'));
  if (!term) return json({ error: 'Escribe el título de la película' }, 400);

  const results = await searchTmdbMovies(term);
  return results ? json(results) : json({ error: 'TMDB no respondió' }, 502);
};
