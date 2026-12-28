/**
 * Series sync — fetches show metadata from Trakt API
 * and caches them in D1 (series_cache table).
 *
 * Unlike movies, the watched list is managed manually by the user.
 * This service only syncs show metadata for slugs present in series_watched.
 */

import { env } from 'cloudflare:workers';
import {
  fetchTmdbShowBasic, fetchTmdbShowById, fetchTmdbShowBySlug, fetchTmdbTvEnglishTitle, fetchTmdbTvScore,
  TMDB_SOURCE, type TmdbShowBasic,
} from './tmdbSeries';
import { traktImage, traktPoster } from '../utils/mediaImages';
import { seriesSlugCandidates } from '../utils/mediaQuery';
import { fetchImdbRating } from './omdb';

const TRAKT_API_URL = 'https://api.trakt.tv';

function getTraktHeaders() {
  return {
    'Content-Type': 'application/json',
    'trakt-api-key': env.TRAKT_CLIENT_ID,
    'trakt-api-version': '2',
    'User-Agent': 'neon-burst/1.0',
  };
}

interface TraktShow {
  title: string;
  year: number;
  ids: { trakt: number; slug: string; imdb: string; tmdb: number };
  overview: string;
  runtime: number;
  rating: number;
  genres: string[];
  network: string;
  status: string;
  images?: { poster?: string[]; fanart?: string[]; thumb?: string[] };
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

async function fetchShowInfo(slug: string): Promise<TraktShow | null> {
  try {
    const res = await fetch(`${TRAKT_API_URL}/shows/${slug}?extended=full`, {
      headers: getTraktHeaders(),
    });
    if (!res.ok) {
      console.error(`[series] fetchShowInfo ${slug} failed: ${res.status} ${res.statusText}`);
      return null;
    }
    return await res.json() as TraktShow;
  } catch (e) {
    console.error(`[series] fetchShowInfo ${slug} error:`, e);
    return null;
  }
}

/**
 * Completa desde TMDB el póster y el fondo de una serie que quedó sin imagen:
 * Trakt ya no sirve las suyas. Best-effort: nunca bloquea el alta ni el sync.
 */
async function fillMissingArt(db: D1Database, slug: string): Promise<void> {
  try {
    const row = await db.prepare(
      `SELECT tmdb_id FROM series_cache
       WHERE trakt_slug = ? AND tmdb_id IS NOT NULL AND (poster IS NULL OR poster = '')`
    ).bind(slug).first<{ tmdb_id: number }>();
    const show = row && await fetchTmdbShowBasic(row.tmdb_id);
    if (!show) return;
    await db.prepare(
      `UPDATE series_cache SET
        poster = COALESCE(NULLIF(poster, ''), ?), thumb = COALESCE(NULLIF(thumb, ''), ?)
       WHERE trakt_slug = ?`
    ).bind(show.poster, show.thumb, slug).run();
  } catch (e) {
    console.error(`[series] fillMissingArt ${slug} failed:`, e);
  }
}

export class TraktRequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'TraktRequestError';
  }
}

/** Upsert de los datos básicos en series_cache (misma forma venga de Trakt o de TMDB). */
async function upsertShowBasic(db: D1Database, slug: string, row: {
  trakt_id: number | null; tmdb_id: number | null; imdb_id: string;
  title: string; year: number | null; overview: string; rating: number;
  genres: string; network: string; status: string; runtime: number;
  poster: string; thumb: string; poster_trakt?: string; data_source: string;
}): Promise<void> {
  await db.prepare(
    `INSERT INTO series_cache
      (trakt_slug, trakt_id, tmdb_id, imdb_id, title, year, overview, rating, genres, network, status, runtime, poster, thumb, poster_trakt, data_source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(trakt_slug) DO UPDATE SET
      trakt_id=excluded.trakt_id, tmdb_id=excluded.tmdb_id, imdb_id=excluded.imdb_id,
      title=excluded.title, year=excluded.year, overview=excluded.overview,
      rating=excluded.rating, genres=excluded.genres, network=excluded.network,
      status=excluded.status, runtime=excluded.runtime,
      poster=COALESCE(NULLIF(excluded.poster, ''), series_cache.poster),
      thumb=COALESCE(NULLIF(excluded.thumb, ''), series_cache.thumb),
      poster_trakt=COALESCE(NULLIF(excluded.poster_trakt, ''), series_cache.poster_trakt),
      data_source=excluded.data_source, updated_at=excluded.updated_at`
  ).bind(
    slug, row.trakt_id, row.tmdb_id, row.imdb_id,
    row.title, row.year, row.overview, row.rating,
    row.genres, row.network, row.status, row.runtime,
    row.poster, row.thumb, row.poster_trakt || '', row.data_source,
  ).run();

  // Best-effort: no bloquea el alta si TMDB/OMDb fallan o no hay tmdb_id/imdb_id todavía.
  try {
    const [tmdbScore, imdbScore] = await Promise.all([
      row.tmdb_id ? fetchTmdbTvScore(row.tmdb_id) : Promise.resolve(null),
      row.imdb_id && env.OMDB_API_KEY ? fetchImdbRating(row.imdb_id, env.OMDB_API_KEY) : Promise.resolve(null),
    ]);
    if (tmdbScore != null || imdbScore != null) {
      await db.prepare(
        `UPDATE series_cache SET rating_tmdb = ?, rating_imdb = ?, ratings_fetched_at = datetime('now') WHERE trakt_slug = ?`
      ).bind(tmdbScore, imdbScore, slug).run();
    }
  } catch (e) {
    console.error(`[series] upsertShowBasic scores for ${slug} failed:`, e);
  }
}

function upsertTmdbShow(db: D1Database, slug: string, show: TmdbShowBasic): Promise<void> {
  return upsertShowBasic(db, slug, { ...show, trakt_id: null, data_source: TMDB_SOURCE });
}

/**
 * Alta por id de TMDB: devuelve el `trakt_slug` con el que quedó guardada la
 * serie, o null si TMDB no tiene ese id.
 *
 * `trakt_slug` es la clave de todas las tablas de series, así que si la serie ya
 * está en el caché se reutiliza el suyo; si no, se arma uno desde el título.
 */
export async function syncShowByTmdbId(db: D1Database, tmdbId: number): Promise<string | null> {
  const known = await db.prepare('SELECT trakt_slug FROM series_cache WHERE tmdb_id = ? LIMIT 1')
    .bind(tmdbId).first<{ trakt_slug: string }>();
  if (known) return known.trakt_slug;

  const { available, show } = await fetchTmdbShowById(tmdbId);
  if (!show) {
    if (available) return null;
    throw new TraktRequestError(0, 'TMDB no respondió. Intenta de nuevo en un momento.');
  }

  const title = await fetchTmdbTvEnglishTitle(tmdbId) || show.title;
  for (const slug of seriesSlugCandidates(title, show.year, tmdbId)) {
    const taken = await db.prepare('SELECT tmdb_id, year FROM series_cache WHERE trakt_slug = ?')
      .bind(slug).first<{ tmdb_id: number | null; year: number | null }>();
    if (!taken) {
      await upsertTmdbShow(db, slug, show);
      return slug;
    }
    // Fila vieja sin tmdb_id: mismo título y año es la misma serie
    if (!taken.tmdb_id && taken.year === show.year) return slug;
  }
  throw new Error(`No se pudo asignar un slug a la serie ${tmdbId} de TMDB`);
}

/**
 * Fetch and cache a single show by slug.
 * Called when user adds a new series entry and it's not cached yet.
 *
 * Trakt es la fuente primaria. Si Trakt falla (403 por API de pago, 429, red),
 * cae a TMDB como fallback temporal y marca la fila con data_source='tmdb'.
 * Solo lanza TraktRequestError si además TMDB falla, para poder reportar la causa real.
 */
export async function syncSingleShow(db: D1Database, slug: string): Promise<boolean> {
  const res = await fetch(`${TRAKT_API_URL}/shows/${slug}?extended=full`, {
    headers: getTraktHeaders(),
  }).catch(() => null);

  // Trakt OK → fuente primaria
  if (res?.ok) {
    const show = await res.json() as TraktShow;
    await upsertShowBasic(db, slug, {
      trakt_id: show.ids.trakt,
      tmdb_id: show.ids.tmdb || null,
      imdb_id: show.ids.imdb || '',
      title: show.title,
      year: show.year || null,
      overview: show.overview || '',
      rating: Math.round((show.rating || 0) * 10) / 10,
      genres: show.genres?.join(', ') || '',
      network: show.network || '',
      status: show.status || '',
      runtime: show.runtime || 0,
      poster: traktImage(show.images?.poster?.[0]),
      thumb: traktImage(show.images?.fanart?.[0] || show.images?.thumb?.[0]),
      poster_trakt: traktPoster(show.images?.poster?.[0]),
      data_source: 'trakt',
    });
    await fillMissingArt(db, slug);
    return true;
  }

  // Trakt no disponible (o serie inexistente) → fallback a TMDB
  const status = res?.status ?? 0;
  console.warn(`[series] Trakt no disponible para ${slug} (${status || 'sin respuesta'}), usando fallback TMDB`);

  const tmdb = await fetchTmdbShowBySlug(slug);

  if (tmdb.show) {
    await upsertTmdbShow(db, slug, tmdb.show);
    return true;
  }

  // TMDB respondió y no existe la serie → slug inválido (404 para el cliente)
  if (tmdb.available && !tmdb.found) return false;
  if (status === 404) return false;

  // Ninguna de las dos APIs se pudo consultar
  const detail = status === 403
    ? 'Trakt no está disponible (403) y tampoco se pudo consultar TMDB. Revisa TMDB_API_KEY.'
    : status === 429
      ? 'Trakt está limitando las peticiones (429) y tampoco se pudo consultar TMDB.'
      : status
        ? `Error de la API de Trakt (${status}) y tampoco se pudo consultar TMDB.`
        : 'No se pudo conectar con Trakt ni con TMDB';
  throw new TraktRequestError(status, detail);
}

/**
 * Cron sync — syncs metadata for shows watched in current year or with ongoing status.
 */
export async function syncSeries(db: D1Database): Promise<{ synced: number; errors: number }> {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS series_cache (
      trakt_slug TEXT PRIMARY KEY, trakt_id INTEGER, tmdb_id INTEGER, imdb_id TEXT,
      title TEXT NOT NULL, year INTEGER, overview TEXT, rating REAL DEFAULT 0,
      genres TEXT, network TEXT, status TEXT, runtime INTEGER DEFAULT 0,
      poster TEXT, thumb TEXT, poster_trakt TEXT, season_posters_trakt_json TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();

  await db.prepare(`
    CREATE TABLE IF NOT EXISTS series_watched (
      id INTEGER PRIMARY KEY AUTOINCREMENT, trakt_slug TEXT NOT NULL,
      season_number INTEGER NOT NULL, year_watched INTEGER NOT NULL,
      platform TEXT, status_viewed TEXT DEFAULT 'completed',
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(trakt_slug, season_number)
    )
  `).run();

  const currentYear = new Date().getFullYear();

  // Get unique slugs for current year or ongoing series
  const { results: rows } = await db.prepare(
    `SELECT DISTINCT trakt_slug FROM series_watched
     WHERE year_watched = ? OR status_viewed = 'ongoing'`
  ).bind(currentYear).all<{ trakt_slug: string }>();

  if (!rows.length) return { synced: 0, errors: 0 };

  let synced = 0, errors = 0;

  for (const row of rows) {
    const show = await fetchShowInfo(row.trakt_slug);
    await sleep(300);

    if (!show) { errors++; continue; }

    const poster = traktImage(show.images?.poster?.[0]);
    const thumb = traktImage(show.images?.fanart?.[0] || show.images?.thumb?.[0]);

    try {
      await db.prepare(
        `INSERT INTO series_cache
          (trakt_slug, trakt_id, tmdb_id, imdb_id, title, year, overview, rating, genres, network, status, runtime, poster, thumb, poster_trakt, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(trakt_slug) DO UPDATE SET
          trakt_id=excluded.trakt_id, tmdb_id=excluded.tmdb_id, imdb_id=excluded.imdb_id,
          title=excluded.title, year=excluded.year, overview=excluded.overview,
          rating=excluded.rating, genres=excluded.genres, network=excluded.network,
          status=excluded.status, runtime=excluded.runtime,
          poster=COALESCE(NULLIF(excluded.poster, ''), series_cache.poster),
          thumb=COALESCE(NULLIF(excluded.thumb, ''), series_cache.thumb),
          poster_trakt=COALESCE(NULLIF(excluded.poster_trakt, ''), series_cache.poster_trakt),
          updated_at=excluded.updated_at`
      ).bind(
        row.trakt_slug, show.ids.trakt, show.ids.tmdb || null, show.ids.imdb || '',
        show.title, show.year || null, show.overview || '',
        Math.round((show.rating || 0) * 10) / 10,
        show.genres?.join(', ') || '', show.network || '', show.status || '',
        show.runtime || 0, poster, thumb, traktPoster(show.images?.poster?.[0]),
      ).run();
      await fillMissingArt(db, row.trakt_slug);
      synced++;
    } catch { errors++; }
  }

  return { synced, errors };
}
