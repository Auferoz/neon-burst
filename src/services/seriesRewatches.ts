/**
 * Seasons watched again (series_rewatches). The first time stays in series_watched, so its state and
 * its episodes never mix with these. A season counts once per year, like movies.
 */

import type { RewatchData } from '../utils/rewatch';

export interface RewatchRow extends RewatchData {
  id: number;
  trakt_slug: string;
  season_number: number;
  created_at: string;
  updated_at: string;
}

export class RewatchFailure extends Error {
  constructor(public status: 404 | 409, message: string) {
    super(message);
    this.name = 'RewatchFailure';
  }
}

const COLUMNS = 'id, trakt_slug, season_number, year_watched, watched_on, platform, created_at, updated_at';

export async function getRewatches(db: D1Database, slug: string): Promise<RewatchRow[]> {
  const { results } = await db.prepare(
    `SELECT ${COLUMNS} FROM series_rewatches WHERE trakt_slug = ? ORDER BY season_number, year_watched`
  ).bind(slug).all<RewatchRow>();
  return results;
}

/** Throws when there is no first time, or when the season is already there that year. `id` is the one being changed. */
async function check(db: D1Database, slug: string, season: number, year: number, id = 0): Promise<void> {
  const first = await db.prepare('SELECT year_watched FROM series_watched WHERE trakt_slug = ? AND season_number = ?')
    .bind(slug, season).first<{ year_watched: number }>();
  if (!first) {
    throw new RewatchFailure(404, `Todavía no tienes registrada la temporada ${season}: agrégala primero como vista`);
  }
  const twin = await db.prepare(
    'SELECT id FROM series_rewatches WHERE trakt_slug = ? AND season_number = ? AND year_watched = ? AND id <> ?'
  ).bind(slug, season, year, id).first();
  if (twin || first.year_watched === year) {
    throw new RewatchFailure(409, `La temporada ${season} ya está registrada en ${year}`);
  }
}

const find = (db: D1Database, id: number) =>
  db.prepare(`SELECT ${COLUMNS} FROM series_rewatches WHERE id = ?`).bind(id).first<RewatchRow>();

export async function addRewatch(db: D1Database, slug: string, season: number, data: RewatchData): Promise<RewatchRow> {
  await check(db, slug, season, data.year_watched);
  const result = await db.prepare(
    'INSERT INTO series_rewatches (trakt_slug, season_number, year_watched, watched_on, platform) VALUES (?, ?, ?, ?, ?)'
  ).bind(slug, season, data.year_watched, data.watched_on, data.platform).run();
  return (await find(db, result.meta.last_row_id as number))!;
}

export async function updateRewatch(db: D1Database, id: number, data: RewatchData): Promise<RewatchRow | null> {
  const row = await find(db, id);
  if (!row) return null;
  await check(db, row.trakt_slug, row.season_number, data.year_watched, id);
  await db.prepare(
    "UPDATE series_rewatches SET year_watched = ?, watched_on = ?, platform = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(data.year_watched, data.watched_on, data.platform, id).run();
  return find(db, id);
}

export async function deleteRewatch(db: D1Database, id: number): Promise<boolean> {
  const result = await db.prepare('DELETE FROM series_rewatches WHERE id = ?').bind(id).run();
  return (result.meta.changes ?? 0) > 0;
}

/** Why the first time cannot change as asked, or null. `year` is its new year; without it, it is being deleted. */
export async function firstTimeProblem(db: D1Database, id: number, year?: number): Promise<string | null> {
  const { results } = await db.prepare(
    `SELECT r.year_watched FROM series_rewatches r
     JOIN series_watched w ON w.trakt_slug = r.trakt_slug AND w.season_number = r.season_number
     WHERE w.id = ?`
  ).bind(id).all<{ year_watched: number }>();
  if (year === undefined) return results.length ? 'Esta temporada tiene repeticiones: elimínalas primero' : null;
  return results.some(r => r.year_watched === year) ? `Ya hay una repetición de esta temporada en ${year}` : null;
}
