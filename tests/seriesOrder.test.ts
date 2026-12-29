import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { getAllSeries } from '../src/services/seriesService';

vi.mock('cloudflare:workers', () => ({ env: {} }));

it('lists the last watched season first, whenever it was added', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('db/schema.sql', 'utf8'));
  // Columns the site adds later, which the schema file does not have.
  const has = db.prepare("SELECT name FROM pragma_table_info('series_cache')").all().map(c => c.name);
  for (const column of ['season_posters_json', 'season_posters_trakt_json', 'poster_trakt', 'rating_tmdb', 'rating_imdb']) {
    if (!has.includes(column)) db.exec(`ALTER TABLE series_cache ADD COLUMN ${column}`);
  }
  const season = db.prepare(
    `INSERT INTO series_watched (trakt_slug, season_number, year_watched, status_viewed, created_at) VALUES (?, ?, ?, 'completed', ?)`
  );
  const episode = db.prepare('INSERT INTO series_episodes (trakt_slug, season_number, episode_number, watched_on) VALUES (?, ?, ?, ?)');
  season.run('imported', 1, 2026, '2026-12-29 19:13:18');
  episode.run('imported', 1, 1, '2026-05-04');
  episode.run('imported', 1, 2, '2026-05-13');
  season.run('imported', 2, 2026, '2026-12-29 19:13:18');
  episode.run('imported', 2, 1, '2026-12-28');
  season.run('no-episodes', 1, 2026, '2026-08-16 00:10:18');
  season.run('no-days', 1, 2026, '2026-07-01 00:00:00');
  episode.run('no-days', 1, 1, null);
  season.run('last-year', 1, 2025, '2026-12-29 20:00:00');
  episode.run('last-year', 1, 1, '2025-12-31');

  const d1 = { prepare: (sql: string) => ({ all: async () => ({ results: db.prepare(sql).all() }) }) };
  const list = await getAllSeries(d1 as unknown as D1Database);
  expect(list.map(s => `${s.trakt_slug} ${s.season_number}`))
    .toEqual(['imported 2', 'no-episodes 1', 'no-days 1', 'imported 1', 'last-year 1']);
});
