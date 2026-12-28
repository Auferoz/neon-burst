import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { setSeasonEpisodes } from '../../../services/seriesEpisodes';
import { syncShowByTmdbId } from '../../../services/seriesSync';
import { fetchTmdbEpisodeList, fetchTmdbShowPreview } from '../../../services/tmdbSeries';
import { parseSeasonProgress } from '../../../utils/seasonEpisodes';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const positive = (value: string | null) => (value && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null);

/**
 * GET /api/series/episodes?tmdb_id=<id>&from=<temporada> — los episodios de una
 * serie según TMDB, sin guardar nada. La app los usa para llevar los pendientes
 * con la misma numeración que el PUT de abajo.
 */
export const GET: APIRoute = async ({ url }) => {
  const id = positive(url.searchParams.get('tmdb_id'));
  const from = positive(url.searchParams.get('from') ?? '1');
  if (!id || !from) return json({ error: 'tmdb_id y from deben ser números mayores que 0' }, 400);

  const { available, list } = await fetchTmdbEpisodeList(id, from);
  if (!available) return json({ error: 'TMDB no respondió' }, 502);
  return list ? json(list) : json({ error: `TMDB no tiene ninguna serie con el id ${id}` }, 404);
};

/**
 * PUT /api/series/episodes — los episodios vistos de una temporada, todos
 * juntos: mandar dos veces lo mismo da el mismo resultado. Con el primero la
 * temporada queda `ongoing` y con todos `completed`; nunca se borra.
 */
export const PUT: APIRoute = async ({ request }) => {
  const parsed = parseSeasonProgress(await request.json().catch(() => null));
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const progress = parsed.value;

  // Se pregunta siempre a TMDB: el largo guardado de una temporada en emisión envejece
  const { available, preview } = await fetchTmdbShowPreview(progress.tmdb_id);
  if (!available) return json({ error: 'TMDB no respondió. Intenta de nuevo en un momento.' }, 502);
  const season = preview?.seasons.find(s => s.number === progress.season_number);
  if (!season) return json({ error: `TMDB no tiene la temporada ${progress.season_number} de esa serie` }, 404);
  const last = progress.episodes.at(-1)?.number ?? 0;
  if (last > season.episode_count) {
    return json({ error: `La temporada ${season.number} tiene ${season.episode_count} episodios en TMDB` }, 400);
  }

  try {
    const slug = await syncShowByTmdbId(env.DB, progress.tmdb_id);
    if (!slug) return json({ error: `TMDB no tiene ninguna serie con el id ${progress.tmdb_id}` }, 404);
    const entry = await setSeasonEpisodes(env.DB, slug, progress, season.episode_count);
    return json({ trakt_slug: slug, entry });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
};
