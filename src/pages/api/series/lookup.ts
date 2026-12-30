import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import type { WatchedEpisodeRow } from '../../../services/seriesEpisodes';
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
 * `watched_times` dice en qué años, contando las repeticiones.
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

  const episodes = await env.DB.prepare(
    `SELECT e.season_number, e.episode_number AS number, e.watched_on FROM series_episodes e
     JOIN series_cache c ON c.trakt_slug = e.trakt_slug
     WHERE c.tmdb_id = ? ORDER BY e.season_number, e.episode_number`
  ).bind(parsed.id).all<WatchedEpisodeRow>();

  const times = await env.DB.prepare(
    `SELECT w.season_number, w.year_watched
     FROM (SELECT trakt_slug, season_number, year_watched FROM series_watched
           UNION ALL SELECT trakt_slug, season_number, year_watched FROM series_rewatches) w
     JOIN series_cache c ON c.trakt_slug = w.trakt_slug
     WHERE c.tmdb_id = ? ORDER BY w.season_number, w.year_watched`
  ).bind(parsed.id).all<{ season_number: number; year_watched: number }>();

  return json({
    ...preview,
    watched_seasons: (results || []).map(r => r.season_number),
    watched_times: times.results,
    watched_episodes: episodes.results,
  });
};
