/**
 * Series service — D1 CRUD for series_watched + series_cache
 * + on-demand detail fetch from Trakt/TMDB
 */

import { env } from 'cloudflare:workers';
import { fetchTmdbSeasonUpdate, fetchTmdbShowDetail, fetchTmdbTvImdbId, fetchTmdbTvScore, resolveTmdbTvId, TMDB_SOURCE } from './tmdbSeries';
import { blankDeadImages, fillHeadshots, fillImages, fillSeasonImages, liveImage, traktImage, traktPoster } from '../utils/mediaImages';
import { fetchImdbRating } from './omdb';
import { mergeFetchedScores } from './movieScores';
import { isDetailStale, mergeSeasons, seasonsToRefresh } from '../utils/seasonRefresh';
import { getWatchedEpisodes, type WatchedEpisodeRow } from './seriesEpisodes';
import { getRewatches, type RewatchRow } from './seriesRewatches';

const TRAKT_API_URL = 'https://api.trakt.tv';

function getTraktHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'trakt-api-key': env.TRAKT_CLIENT_ID,
    'trakt-api-version': '2',
    'User-Agent': 'neon-burst/1.0',
  };
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

export interface SeriesWatchedRow {
  id: number;
  trakt_slug: string;
  season_number: number;
  year_watched: number;
  platform: string;
  status_viewed: string;
  created_at: string;
  updated_at: string;
}

export interface SeriesCacheRow {
  trakt_slug: string;
  trakt_id: number;
  tmdb_id: number;
  imdb_id: string;
  title: string;
  year: number;
  overview: string;
  rating: number;
  genres: string;
  network: string;
  status: string;
  runtime: number;
  poster: string;
  thumb: string;
}

export interface SeriesEntry extends SeriesWatchedRow {
  /** Una repetición: su `id` es negativo para no chocar con los de series_watched. */
  rewatch: boolean;
  /** Solo en las repeticiones, y null si no se sabe el día. */
  watched_on: string | null;
  title: string;
  year: number;
  overview: string;
  rating: number;
  genres: string;
  network: string;
  status: string;
  runtime: number;
  /** Póster de TMDB. */
  poster: string;
  /** Póster de Trakt: se prueba antes que `poster`. */
  poster_trakt: string | null;
  thumb: string;
  tmdb_id: number;
  imdb_id: string;
  season_poster: string;
  season_poster_trakt: string;
  rating_tmdb: number | null;
  rating_imdb: number | null;
  rating_personal: number | null;
}

/**
 * Todas las temporadas vistas. `rating_personal` sale de series_personal, con
 * LEFT JOIN por trakt_slug: es un score por serie, así que todas las
 * temporadas de un mismo show comparten el mismo valor.
 *
 * Dentro de cada año va primero lo último visto: el día del último episodio
 * o, si no hay ninguno con fecha, el día en que se agregó la temporada.
 * Las repeticiones (series_rewatches) son una fila más, con su propio año y día.
 */
export async function getAllSeries(db: D1Database): Promise<SeriesEntry[]> {
  const { results } = await db.prepare(`
    SELECT w.id, w.trakt_slug, w.season_number, w.year_watched, w.platform, w.status_viewed,
           w.created_at, w.updated_at, w.rewatch, w.watched_on, c.title, c.year, c.overview, c.rating, c.genres, c.network,
           c.status, c.runtime, c.poster, c.poster_trakt, c.thumb, c.tmdb_id, c.imdb_id,
           c.season_posters_json, c.season_posters_trakt_json, c.rating_tmdb, c.rating_imdb, p.rating_personal
    FROM (
      SELECT id, trakt_slug, season_number, year_watched, platform, status_viewed,
             created_at, updated_at, 0 AS rewatch, NULL AS watched_on
      FROM series_watched
      UNION ALL
      SELECT -id, trakt_slug, season_number, year_watched, platform, 'completed',
             created_at, updated_at, 1, watched_on
      FROM series_rewatches
    ) w
    LEFT JOIN series_cache c ON w.trakt_slug = c.trakt_slug
    LEFT JOIN series_personal p ON p.trakt_slug = w.trakt_slug
    LEFT JOIN (
      SELECT trakt_slug, season_number, MAX(watched_on) AS last_day
      FROM series_episodes GROUP BY trakt_slug, season_number
    ) e ON e.trakt_slug = w.trakt_slug AND e.season_number = w.season_number AND w.rewatch = 0
    ORDER BY w.year_watched DESC, COALESCE(w.watched_on, e.last_day, date(w.created_at)) DESC, w.created_at DESC
  `).all<SeriesEntry & { season_posters_json?: string; season_posters_trakt_json?: string }>();

  // Resolve season-specific posters for each entry
  return results.map(r => {
    const { season_posters_json, season_posters_trakt_json, ...entry } = r;
    return {
      ...entry,
      rewatch: Boolean(entry.rewatch),
      season_poster: seasonPosterFrom(season_posters_json, r.season_number),
      season_poster_trakt: seasonPosterFrom(season_posters_trakt_json, r.season_number),
    };
  });
}

/** Póster de una temporada en un mapa JSON `{ "1": "url" }`, o '' si no está. */
function seasonPosterFrom(json: string | null | undefined, season: number): string {
  if (!json) return '';
  try {
    return (JSON.parse(json) as Record<string, string>)[String(season)] || '';
  } catch {
    return '';
  }
}

export async function createSeriesEntry(
  db: D1Database,
  data: { trakt_slug: string; season_number: number; year_watched: number; platform: string; status_viewed: string }
): Promise<SeriesWatchedRow> {
  const result = await db.prepare(
    `INSERT INTO series_watched (trakt_slug, season_number, year_watched, platform, status_viewed)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(
    data.trakt_slug, data.season_number, data.year_watched,
    data.platform || '', data.status_viewed || 'completed'
  ).run();

  const id = result.meta.last_row_id as number;
  return (await db.prepare('SELECT * FROM series_watched WHERE id = ?').bind(id).first<SeriesWatchedRow>())!;
}

export async function updateSeriesEntry(
  db: D1Database,
  id: number,
  data: Partial<{ trakt_slug: string; season_number: number; year_watched: number; platform: string; status_viewed: string }>
): Promise<SeriesWatchedRow | null> {
  const allowedColumns = new Set(['trakt_slug', 'season_number', 'year_watched', 'platform', 'status_viewed']);
  const fields: string[] = [];
  const values: unknown[] = [];

  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && allowedColumns.has(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return null;

  fields.push("updated_at = datetime('now')");
  values.push(id);

  await db.prepare(
    `UPDATE series_watched SET ${fields.join(', ')} WHERE id = ?`
  ).bind(...values).run();

  return db.prepare('SELECT * FROM series_watched WHERE id = ?').bind(id).first<SeriesWatchedRow>();
}

export async function deleteSeriesEntry(db: D1Database, id: number): Promise<boolean> {
  const result = await db.prepare('DELETE FROM series_watched WHERE id = ?').bind(id).run();
  return result.meta.changes > 0;
}

/**
 * Alta/edición/borrado del score personal de una serie.
 * Una fila por trakt_slug: todas las temporadas comparten el mismo score.
 * `ratingPersonal: null` borra la fila (vuelve a "sin puntuar").
 */
export async function setPersonalRating(db: D1Database, traktSlug: string, ratingPersonal: number | null): Promise<void> {
  if (ratingPersonal === null) {
    await db.prepare('DELETE FROM series_personal WHERE trakt_slug = ?').bind(traktSlug).run();
    return;
  }
  await db.prepare(
    `INSERT INTO series_personal (trakt_slug, rating_personal, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(trakt_slug) DO UPDATE SET rating_personal = excluded.rating_personal, updated_at = datetime('now')`
  ).bind(traktSlug, ratingPersonal).run();
}

/**
 * Alta/edición/borrado manual de `rating_tmdb` o `rating_imdb` en series_cache.
 * `value` no nulo guarda el score y prende `*_manual` (el refresco de 30 días
 * y los backfills dejan de tocar ese campo). `value: null` borra el score,
 * apaga `*_manual` y resetea `ratings_fetched_at` para que la próxima visita
 * a la ficha vuelva a pedirlo automáticamente.
 */
export async function setManualScore(
  db: D1Database,
  traktSlug: string,
  field: 'rating_tmdb' | 'rating_imdb',
  value: number | null,
): Promise<void> {
  const manualField = field === 'rating_tmdb' ? 'rating_tmdb_manual' : 'rating_imdb_manual';
  if (value === null) {
    await db.prepare(
      `UPDATE series_cache SET ${field} = NULL, ${manualField} = 0, ratings_fetched_at = NULL WHERE trakt_slug = ?`
    ).bind(traktSlug).run();
    return;
  }
  await db.prepare(
    `UPDATE series_cache SET ${field} = ?, ${manualField} = 1 WHERE trakt_slug = ?`
  ).bind(value, traktSlug).run();
}

// ── Detail interfaces ──

export interface CastMember {
  name: string;
  character: string;
  headshot: string;
  episode_count: number;
  tmdb_id: number | null;
}

export interface Video {
  name: string;
  key: string;
  type: string;
  site: string;
}

export interface SeasonEpisode {
  number: number;
  title: string;
  overview: string;
  rating: number;
  runtime: number;
  first_aired: string;
  screenshot: string;
  episode_type: string;
}

export interface Season {
  number: number;
  title: string;
  episode_count: number;
  aired_episodes: number;
  rating: number;
  overview: string;
  poster: string;
  episodes: SeasonEpisode[];
}

export interface SeriesImages {
  poster: string[];
  fanart: string[];
  thumb: string[];
  banner: string[];
  logo: string[];
  clearart: string[];
}

export interface SeriesDetail {
  trakt_slug: string;
  trakt_id: number;
  tmdb_id: number;
  imdb_id: string;
  title: string;
  year: number;
  overview: string;
  rating: number;
  genres: string;
  network: string;
  status: string;
  runtime: number;
  poster: string;
  poster_trakt: string | null;
  thumb: string;
  tagline: string;
  certification: string;
  country: string;
  language: string;
  trailer: string;
  fanart: string;
  logo: string;
  airs_day: string;
  airs_time: string;
  airs_timezone: string;
  first_aired: string;
  aired_episodes: number;
  cast: CastMember[];
  videos: Video[];
  images: SeriesImages;
  seasons: Season[];
  watched_entries: SeriesWatchedRow[];
  rewatches: RewatchRow[];
  watched_episodes: WatchedEpisodeRow[];
  votes: number;
  rating_tmdb: number | null;
  rating_imdb: number | null;
  rating_personal: number | null;
  rating_tmdb_manual: boolean;
  rating_imdb_manual: boolean;
}

// ── Trakt API types ──

interface TraktShowFull {
  title: string;
  year: number;
  ids: { trakt: number; slug: string; imdb: string; tmdb: number };
  tagline: string;
  overview: string;
  first_aired: string;
  runtime: number;
  certification: string;
  network: string;
  country: string;
  language: string;
  trailer: string;
  status: string;
  rating: number;
  votes: number;
  genres: string[];
  aired_episodes: number;
  airs: { day: string; time: string; timezone: string };
  images?: {
    poster?: string[];
    fanart?: string[];
    thumb?: string[];
    banner?: string[];
    logo?: string[];
    clearart?: string[];
  };
}

interface TraktPerson {
  character: string;
  characters: string[];
  episode_count: number;
  person: {
    name: string;
    ids: { trakt: number; slug: string; imdb: string; tmdb: number };
    images?: { headshot?: string[] };
  };
}

interface TraktSeason {
  number: number;
  title: string;
  episode_count: number;
  aired_episodes: number;
  rating: number;
  overview: string;
  images?: { poster?: string[]; thumb?: string[] };
  episodes?: Array<{
    number: number;
    title: string;
    overview: string;
    rating: number;
    runtime: number;
    first_aired: string;
    episode_type: string;
    images?: { screenshot?: string[] };
  }>;
}

// ── Detail fetch functions ──

async function fetchTraktShow(slug: string): Promise<TraktShowFull | null> {
  try {
    const res = await fetch(`${TRAKT_API_URL}/shows/${slug}?extended=full`, {
      headers: getTraktHeaders(),
    });
    if (!res.ok) {
      console.error(`[series] fetchTraktShow ${slug} failed: ${res.status} ${res.statusText}`);
      return null;
    }
    return await res.json() as TraktShowFull;
  } catch (e) {
    console.error(`[series] fetchTraktShow ${slug} error:`, e);
    return null;
  }
}

async function fetchTraktShowPeople(slug: string): Promise<CastMember[]> {
  try {
    const res = await fetch(`${TRAKT_API_URL}/shows/${slug}/people?extended=full`, {
      headers: getTraktHeaders(),
    });
    if (!res.ok) {
      console.error(`[series] fetchTraktShowPeople ${slug} failed: ${res.status} ${res.statusText}`);
      return [];
    }
    const data = await res.json() as { cast?: TraktPerson[] };
    return (data.cast || []).slice(0, 20).map(p => ({
      name: p.person.name,
      character: p.characters?.[0] || p.character || '',
      headshot: traktImage(p.person.images?.headshot?.[0]),
      episode_count: p.episode_count || 0,
      tmdb_id: p.person.ids?.tmdb || null,
    }));
  } catch (e) {
    console.error(`[series] fetchTraktShowPeople ${slug} error:`, e);
    return [];
  }
}

async function fetchTraktSeasons(slug: string): Promise<{ seasons: Season[]; traktPosters: Record<string, string> }> {
  try {
    const res = await fetch(`${TRAKT_API_URL}/shows/${slug}/seasons?extended=full,episodes`, {
      headers: getTraktHeaders(),
    });
    if (!res.ok) {
      console.error(`[series] fetchTraktSeasons ${slug} failed: ${res.status} ${res.statusText}`);
      return { seasons: [], traktPosters: {} };
    }
    const data = await res.json() as TraktSeason[];
    const regular = data.filter(s => s.number > 0); // Exclude specials (season 0)
    const traktPosters: Record<string, string> = {};
    for (const s of regular) {
      const poster = traktPoster(s.images?.poster?.[0]);
      if (poster) traktPosters[String(s.number)] = poster;
    }
    const seasons = regular.map(s => ({
        number: s.number,
        title: s.title || `Temporada ${s.number}`,
        episode_count: s.episode_count || 0,
        aired_episodes: s.aired_episodes || 0,
        rating: Math.round((s.rating || 0) * 10) / 10,
        overview: s.overview || '',
        poster: traktImage(s.images?.poster?.[0]),
        episodes: (s.episodes || []).map(e => ({
          number: e.number,
          title: e.title || '',
          overview: e.overview || '',
          rating: Math.round((e.rating || 0) * 10) / 10,
          runtime: e.runtime || 0,
          first_aired: e.first_aired || '',
          screenshot: traktImage(e.images?.screenshot?.[0]),
          episode_type: e.episode_type || 'standard',
        })),
      }));
    return { seasons, traktPosters };
  } catch (e) {
    console.error(`[series] fetchTraktSeasons ${slug} error:`, e);
    return { seasons: [], traktPosters: {} };
  }
}

async function fetchTmdbTvVideos(tmdbId: number): Promise<Video[]> {
  if (!tmdbId || !env.TMDB_API_KEY) return [];
  try {
    const res = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}/videos?api_key=${env.TMDB_API_KEY}`);
    if (!res.ok) {
      console.error(`[series] fetchTmdbTvVideos ${tmdbId} failed: ${res.status} ${res.statusText}`);
      return [];
    }
    const data = await res.json() as { results: Array<{ name: string; key: string; type: string; site: string }> };
    return (data.results || [])
      .filter(v => v.site === 'YouTube')
      .slice(0, 10)
      .map(v => ({ name: v.name, key: v.key, type: v.type, site: v.site }));
  } catch (e) {
    console.error(`[series] fetchTmdbTvVideos ${tmdbId} error:`, e);
    return [];
  }
}

// ── Main detail function ──

export async function getSeriesDetail(db: D1Database, slug: string): Promise<SeriesDetail | null> {
  let row = await db.prepare('SELECT * FROM series_cache WHERE trakt_slug = ?').bind(slug).first<Record<string, unknown>>();
  if (!row) return null;

  // On-demand detail fetch (or re-fetch if stale/empty)
  const needsFetch = !row.detail_fetched_at || (
    row.cast_json === '[]' && row.seasons_json === '[]' && row.detail_fetched_at
  );
  if (needsFetch) {
    await fetchSeriesDetail(db, slug, row.tmdb_id as number);
    const updated = await db.prepare('SELECT * FROM series_cache WHERE trakt_slug = ?').bind(slug).first<Record<string, unknown>>();
    if (updated) row = updated;
  } else {
    row = { ...row, ...await refreshSeasonsIfStale(db, slug, row) };
  }

  const scores = await refreshSeriesScoresIfStale(
    db,
    slug,
    (row.tmdb_id as number | null) ?? null,
    (row.imdb_id as string) || '',
    (row.rating_tmdb as number | null) ?? null,
    (row.rating_imdb as number | null) ?? null,
    !!(row.rating_tmdb_manual as number | null),
    !!(row.rating_imdb_manual as number | null),
    (row.ratings_fetched_at as string | null) ?? null,
  );
  row.rating_tmdb = scores.rating_tmdb;
  row.rating_imdb = scores.rating_imdb;
  if (scores.tmdb_id != null) row.tmdb_id = scores.tmdb_id;
  if (scores.imdb_id) row.imdb_id = scores.imdb_id;

  const personal = await db.prepare('SELECT rating_personal FROM series_personal WHERE trakt_slug = ?')
    .bind(slug).first<{ rating_personal: number }>();

  return rowToSeriesDetail(db, row, personal?.rating_personal ?? null);
}

/**
 * El detalle se guarda en la primera visita: sin esto, una temporada guardada
 * antes de su estreno se quedaba para siempre con "Episode 1" y sin capturas.
 * Completa desde TMDB lo que falta y suma episodios y temporadas nuevas, sin
 * pisar lo que ya estaba bien. Si TMDB falla no toca nada y reintenta en la
 * próxima visita. Devuelve las columnas que cambiaron.
 */
async function refreshSeasonsIfStale(
  db: D1Database,
  slug: string,
  row: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const tmdbId = row.tmdb_id as number | null;
  if (!tmdbId) return {};

  let stored: Season[];
  let posters: Record<string, string>;
  try {
    stored = JSON.parse(blankDeadImages((row.seasons_json as string) || '[]'));
    posters = JSON.parse((row.season_posters_json as string) || '{}');
  } catch {
    return {};
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  if (!isDetailStale(row.detail_fetched_at as string | null, (row.status as string) || '', stored, now)) return {};

  const update = await fetchTmdbSeasonUpdate(tmdbId, available => seasonsToRefresh(stored, available, today));
  if (!update) return {};

  const seasons = mergeSeasons(stored, update.seasons, today);
  for (const s of seasons) {
    if (s.poster && !posters[String(s.number)]) posters[String(s.number)] = s.poster;
  }
  const changes = {
    status: update.status || (row.status as string) || '',
    aired_episodes: seasons.reduce((sum, s) => sum + s.aired_episodes, 0) || (row.aired_episodes as number) || 0,
    seasons_json: JSON.stringify(seasons),
    season_posters_json: JSON.stringify(posters),
  };

  try {
    await db.prepare(
      `UPDATE series_cache SET status = ?, aired_episodes = ?, seasons_json = ?, season_posters_json = ?,
        detail_fetched_at = datetime('now') WHERE trakt_slug = ?`
    ).bind(changes.status, changes.aired_episodes, changes.seasons_json, changes.season_posters_json, slug).run();
  } catch (e) {
    console.error(`[series] refreshSeasonsIfStale ${slug} failed:`, e);
  }
  return changes;
}

const SCORES_STALE_MS = 30 * 24 * 60 * 60 * 1000; // 30 días

function isScoresStale(fetchedAt: string | null): boolean {
  if (!fetchedAt) return true;
  const fetchedMs = Date.parse(fetchedAt.replace(' ', 'T') + 'Z');
  if (Number.isNaN(fetchedMs)) return true;
  return Date.now() - fetchedMs > SCORES_STALE_MS;
}

/**
 * Refresca rating_tmdb / rating_imdb en la visita a la ficha si nunca se
 * pidieron o si pasaron más de 30 días. También completa tmdb_id / imdb_id en
 * series_cache si faltaban: a diferencia de movies_cache (donde tmdb_id es la
 * clave de unión y siempre existe), series_cache puede tener ambos en null
 * cuando el alta vino de Trakt sin ese dato.
 *
 * Un fetch que falla no borra el valor anterior, y sin OMDB_API_KEY
 * simplemente no toca rating_imdb.
 */
async function refreshSeriesScoresIfStale(
  db: D1Database,
  traktSlug: string,
  tmdbId: number | null,
  imdbId: string,
  currentTmdb: number | null,
  currentImdb: number | null,
  currentTmdbManual: boolean,
  currentImdbManual: boolean,
  ratingsFetchedAt: string | null,
): Promise<{ rating_tmdb: number | null; rating_imdb: number | null; tmdb_id: number | null; imdb_id: string | null }> {
  if (!isScoresStale(ratingsFetchedAt)) {
    return { rating_tmdb: currentTmdb, rating_imdb: currentImdb, tmdb_id: null, imdb_id: null };
  }

  const resolvedTmdbId = tmdbId || await resolveTmdbTvId(traktSlug);
  const resolvedImdbId = imdbId || (resolvedTmdbId ? await fetchTmdbTvImdbId(resolvedTmdbId) : null) || '';

  // Un campo manual no se refetchea: se ahorra la llamada y de paso se
  // garantiza que mergeFetchedScores no tenga nada que pisar.
  const [tmdbScore, imdbScore] = await Promise.all([
    !currentTmdbManual && resolvedTmdbId ? fetchTmdbTvScore(resolvedTmdbId) : Promise.resolve(null),
    !currentImdbManual && resolvedImdbId && env.OMDB_API_KEY ? fetchImdbRating(resolvedImdbId, env.OMDB_API_KEY) : Promise.resolve(null),
  ]);

  const merged = mergeFetchedScores(
    { rating_tmdb: currentTmdb, rating_imdb: currentImdb, rating_tmdb_manual: currentTmdbManual, rating_imdb_manual: currentImdbManual },
    { rating_tmdb: tmdbScore, rating_imdb: imdbScore },
  );

  try {
    await db.prepare(
      `UPDATE series_cache SET rating_tmdb = ?, rating_imdb = ?,
        tmdb_id = COALESCE(tmdb_id, ?), imdb_id = CASE WHEN imdb_id IS NULL OR imdb_id = '' THEN ? ELSE imdb_id END,
        ratings_fetched_at = datetime('now') WHERE trakt_slug = ?`
    ).bind(merged.rating_tmdb, merged.rating_imdb, resolvedTmdbId, resolvedImdbId || null, traktSlug).run();
  } catch (e) {
    console.error(`[series] refreshSeriesScoresIfStale ${traktSlug} failed:`, e);
  }

  return {
    rating_tmdb: merged.rating_tmdb,
    rating_imdb: merged.rating_imdb,
    tmdb_id: tmdbId ? null : resolvedTmdbId,
    imdb_id: imdbId ? null : (resolvedImdbId || null),
  };
}

async function rowToSeriesDetail(db: D1Database, row: Record<string, unknown>, ratingPersonal: number | null = null): Promise<SeriesDetail> {
  let cast: CastMember[] = [];
  let videos: Video[] = [];
  let images: SeriesImages = { poster: [], fanart: [], thumb: [], banner: [], logo: [], clearart: [] };
  let seasons: Season[] = [];

  try { cast = JSON.parse(blankDeadImages((row.cast_json as string) || '[]')); } catch { /* */ }
  try { videos = JSON.parse((row.videos_json as string) || '[]'); } catch { /* */ }
  try { images = JSON.parse(blankDeadImages((row.images_json as string) || '{}')); } catch { /* */ }
  try { seasons = JSON.parse(blankDeadImages((row.seasons_json as string) || '[]')); } catch { /* */ }

  // Fetch watched entries
  const { results: watched } = await db.prepare(
    'SELECT * FROM series_watched WHERE trakt_slug = ? ORDER BY season_number ASC'
  ).bind(row.trakt_slug as string).all<SeriesWatchedRow>();

  let trailer = (row.trailer as string) || '';
  // If trailer is a full YouTube URL, extract the ID
  if (trailer && trailer.includes('youtube')) {
    const match = trailer.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
    trailer = match?.[1] || trailer;
  }

  return {
    trakt_slug: (row.trakt_slug as string) || '',
    trakt_id: row.trakt_id as number,
    tmdb_id: row.tmdb_id as number,
    imdb_id: (row.imdb_id as string) || '',
    title: (row.title as string) || '',
    year: row.year as number,
    overview: (row.overview as string) || '',
    rating: (row.rating as number) || 0,
    genres: (row.genres as string) || '',
    network: (row.network as string) || '',
    status: (row.status as string) || '',
    runtime: (row.runtime as number) || 0,
    poster: liveImage(row.poster as string),
    poster_trakt: (row.poster_trakt as string | null) ?? null,
    thumb: liveImage(row.thumb as string),
    tagline: (row.tagline as string) || '',
    certification: (row.certification as string) || '',
    country: (row.country as string) || '',
    language: (row.language as string) || '',
    trailer,
    fanart: liveImage(row.fanart as string),
    logo: liveImage(row.logo as string),
    airs_day: (row.airs_day as string) || '',
    airs_time: (row.airs_time as string) || '',
    airs_timezone: (row.airs_timezone as string) || '',
    first_aired: (row.first_aired as string) || '',
    aired_episodes: (row.aired_episodes as number) || 0,
    cast,
    videos,
    images,
    seasons,
    watched_entries: watched,
    rewatches: await getRewatches(db, row.trakt_slug as string),
    watched_episodes: await getWatchedEpisodes(db, row.trakt_slug as string),
    votes: (row.votes as number) || 0,
    rating_tmdb: (row.rating_tmdb as number | null) ?? null,
    rating_imdb: (row.rating_imdb as number | null) ?? null,
    rating_personal: ratingPersonal,
    rating_tmdb_manual: !!(row.rating_tmdb_manual as number | null),
    rating_imdb_manual: !!(row.rating_imdb_manual as number | null),
  };
}

/**
 * Fallback temporal: arma el detalle desde TMDB cuando Trakt no está disponible.
 * Escribe en las mismas columnas y marca data_source='tmdb' para poder
 * re-fetchear desde Trakt cuando la API vuelva a estar accesible.
 */
async function fetchSeriesDetailFromTmdb(db: D1Database, slug: string, tmdbId: number): Promise<void> {
  const resolvedId = tmdbId || await resolveTmdbTvId(slug);
  if (!resolvedId) {
    console.error(`[series] fallback TMDB: no se pudo resolver el id para ${slug}`);
    return;
  }

  const detail = await fetchTmdbShowDetail(resolvedId);
  if (!detail) return;

  const seasonPosters: Record<string, string> = {};
  for (const s of detail.seasons) {
    if (s.poster) seasonPosters[String(s.number)] = s.poster;
  }

  try {
    await db.prepare(`
      UPDATE series_cache SET
        tmdb_id = ?, tagline = ?, certification = ?, country = ?, language = ?,
        trailer = ?, fanart = ?, logo = ?,
        first_aired = ?, aired_episodes = ?,
        cast_json = ?, videos_json = ?, images_json = ?, seasons_json = ?,
        season_posters_json = ?, votes = ?,
        data_source = ?, detail_fetched_at = datetime('now')
      WHERE trakt_slug = ?
    `).bind(
      resolvedId, detail.tagline, detail.certification, detail.country, detail.language,
      detail.trailer, detail.fanart, detail.logo,
      detail.first_aired, detail.aired_episodes,
      JSON.stringify(detail.cast), JSON.stringify(detail.videos),
      JSON.stringify(detail.images), JSON.stringify(detail.seasons),
      JSON.stringify(seasonPosters), detail.votes,
      TMDB_SOURCE, slug,
    ).run();
  } catch (e) {
    console.error(`[series] fallback TMDB: DB update for ${slug} failed:`, e);
  }
}

async function fetchSeriesDetail(db: D1Database, slug: string, tmdbId: number): Promise<void> {
  // 1. Fetch full Trakt show data
  const show = await fetchTraktShow(slug);
  // Trakt caído (API de pago / 403) → fallback temporal a TMDB
  if (!show) {
    await fetchSeriesDetailFromTmdb(db, slug, tmdbId);
    return;
  }
  await sleep(300);

  // 2. Fetch cast
  const traktCast = await fetchTraktShowPeople(slug);
  await sleep(300);

  // 3. Fetch seasons + episodes
  const { seasons: traktSeasons, traktPosters } = await fetchTraktSeasons(slug);
  await sleep(300);

  // 4. Fetch TMDB videos
  const videos = await fetchTmdbTvVideos(tmdbId);

  // Trakt ya no sirve imágenes: sus datos se guardan igual y las fotos salen de TMDB
  const art = tmdbId ? await fetchTmdbShowDetail(tmdbId) : null;
  const cast = fillHeadshots(traktCast, art?.cast);
  const seasons = fillSeasonImages(traktSeasons, art?.seasons);
  const images: SeriesImages = fillImages({
    poster: (show.images?.poster || []).map(traktImage).filter(Boolean),
    fanart: (show.images?.fanart || []).map(traktImage).filter(Boolean),
    thumb: (show.images?.thumb || []).map(traktImage).filter(Boolean),
    banner: (show.images?.banner || []).map(traktImage).filter(Boolean),
    logo: (show.images?.logo || []).map(traktImage).filter(Boolean),
    clearart: (show.images?.clearart || []).map(traktImage).filter(Boolean),
  }, art?.images);

  const fanart = images.fanart[0] || art?.fanart || '';
  const logo = images.logo[0] || '';

  let trailer = '';
  if (show.trailer) {
    const match = show.trailer.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
    trailer = match?.[1] || '';
  }

  // Build season posters map: { "1": "url", "2": "url", ... }
  const seasonPosters: Record<string, string> = {};
  for (const s of seasons) {
    if (s.poster) seasonPosters[String(s.number)] = s.poster;
  }

  try {
    await db.prepare(`
      UPDATE series_cache SET
        tagline = ?, certification = ?, country = ?, language = ?,
        trailer = ?, fanart = ?, logo = ?,
        airs_day = ?, airs_time = ?, airs_timezone = ?,
        first_aired = ?, aired_episodes = ?,
        cast_json = ?, videos_json = ?, images_json = ?, seasons_json = ?,
        season_posters_json = ?,
        season_posters_trakt_json = COALESCE(?, season_posters_trakt_json), votes = ?,
        data_source = 'trakt', detail_fetched_at = datetime('now')
      WHERE trakt_slug = ?
    `).bind(
      show.tagline || '', show.certification || '', show.country || '', show.language || '',
      trailer, fanart, logo,
      show.airs?.day || '', show.airs?.time || '', show.airs?.timezone || '',
      show.first_aired || '', show.aired_episodes || 0,
      JSON.stringify(cast), JSON.stringify(videos), JSON.stringify(images), JSON.stringify(seasons),
      JSON.stringify(seasonPosters),
      Object.keys(traktPosters).length ? JSON.stringify(traktPosters) : null, show.votes || 0, slug,
    ).run();
  } catch (e) {
    console.error(`[series] fetchSeriesDetail DB update for ${slug} failed:`, e);
  }
}
