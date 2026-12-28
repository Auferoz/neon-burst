import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { fetchTmdbShowPreview } from '../../../services/tmdbSeries';
import { parseSeriesQuery } from '../../../utils/mediaQuery';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * GET /api/series/lookup?q=<id o URL de TMDB> — la serie con sus temporadas,
 * sin guardar nada, y cuáles ya están registradas para no cargarlas dos veces.
 */
export const GET: APIRoute = async ({ url }) => {
  const parsed = parseSeriesQuery(url.searchParams.get('q') || '');
  if (parsed?.kind !== 'tmdb') {
    return json({ error: 'Escribe el id o la URL de la serie en TMDB' }, 400);
  }

  const { available, preview } = await fetchTmdbShowPreview(parsed.id);
  if (!available) return json({ error: 'TMDB no respondió' }, 502);
  if (!preview) return json({ error: `TMDB no tiene ninguna serie con el id ${parsed.id}` }, 404);

  const { results } = await env.DB.prepare(
    `SELECT w.season_number FROM series_watched w
     JOIN series_cache c ON c.trakt_slug = w.trakt_slug
     WHERE c.tmdb_id = ? ORDER BY w.season_number`
  ).bind(parsed.id).all<{ season_number: number }>();

  return json({
    ...preview,
    watched_seasons: (results || []).map(r => r.season_number),
  });
};
