/** Watched episodes (series_episodes) and the season state they imply (series_watched). */

import { seasonStatus, type SeasonProgress, type WatchedEpisode } from '../utils/seasonEpisodes';
import type { SeriesWatchedRow } from './seriesService';

export interface WatchedEpisodeRow extends WatchedEpisode {
  season_number: number;
}

export async function getWatchedEpisodes(db: D1Database, slug: string): Promise<WatchedEpisodeRow[]> {
  const { results } = await db.prepare(
    `SELECT season_number, episode_number AS number, watched_on FROM series_episodes
     WHERE trakt_slug = ? ORDER BY season_number, episode_number`
  ).bind(slug).all<WatchedEpisodeRow>();
  return results;
}

/**
 * Leaves the season with exactly these episodes and updates its state. The
 * season's row is created with the first episode and never deleted; its year
 * and platform are only written then, so later edits on the site are kept.
 * Returns null when there was nothing to record.
 */
export async function setSeasonEpisodes(
  db: D1Database,
  slug: string,
  progress: SeasonProgress,
  total: number,
): Promise<SeriesWatchedRow | null> {
  const { season_number: season, episodes } = progress;
  const findRow = () => db.prepare('SELECT * FROM series_watched WHERE trakt_slug = ? AND season_number = ?')
    .bind(slug, season).first<SeriesWatchedRow>();

  const row = await findRow();
  const before = (await getWatchedEpisodes(db, slug)).filter(e => e.season_number === season).map(e => e.number);
  if (!episodes.length && !before.length) return row;

  const status = seasonStatus({
    current: row?.status_viewed ?? null, before, after: episodes.map(e => e.number), total,
  });
  // One JSON parameter: D1 allows only 100 per statement.
  const list = JSON.stringify(episodes);

  await db.batch([
    db.prepare(
      `DELETE FROM series_episodes WHERE trakt_slug = ? AND season_number = ?
       AND episode_number NOT IN (SELECT json_extract(value, '$.number') FROM json_each(?))`
    ).bind(slug, season, list),
    db.prepare(
      `INSERT INTO series_episodes (trakt_slug, season_number, episode_number, watched_on)
       SELECT ?, ?, json_extract(value, '$.number'), json_extract(value, '$.watched_on') FROM json_each(?) WHERE true
       ON CONFLICT(trakt_slug, season_number, episode_number) DO UPDATE SET watched_on = excluded.watched_on`
    ).bind(slug, season, list),
    db.prepare(
      `INSERT INTO series_watched (trakt_slug, season_number, year_watched, platform, status_viewed)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(trakt_slug, season_number) DO UPDATE SET
         status_viewed = excluded.status_viewed, updated_at = datetime('now')`
    ).bind(slug, season, progress.year_watched, progress.platform, status),
  ]);
  return findRow();
}
