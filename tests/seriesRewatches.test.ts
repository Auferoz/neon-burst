import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, expect, it, vi } from 'vitest';

const cloudflare = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('cloudflare:workers', () => cloudflare);
import { POST } from '../src/pages/api/series/index';
import * as entry from '../src/pages/api/series/[id]';
import * as rewatch from '../src/pages/api/series/rewatches/[id]';
import { getAllSeries } from '../src/services/seriesService';

let db: DatabaseSync;

/** The part of D1 that these services use, over a real SQLite. */
function asD1(sqlite: DatabaseSync): D1Database {
  const statement = (sql: string, values: SQLInputValue[] = []) => ({
    bind: (...next: SQLInputValue[]) => statement(sql, next),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    run: async () => {
      const { changes, lastInsertRowid } = sqlite.prepare(sql).run(...values);
      return { meta: { changes: Number(changes), last_row_id: Number(lastInsertRowid) } };
    },
  });
  return { prepare: (sql: string) => statement(sql) } as unknown as D1Database;
}

async function call(route: typeof POST, body?: unknown, id = '') {
  const request = new Request('https://x/api/series', { method: 'POST', body: JSON.stringify(body ?? {}) });
  const res = await route({ request, params: { id } } as unknown as Parameters<typeof POST>[0]);
  return { status: res.status, body: await res.json() as Record<string, unknown> };
}
const add = (body: object) => call(POST, { trakt_slug: 'dark', season_number: 1, rewatch: true, ...body });
const list = async () => (await getAllSeries(asD1(db)))
  .map(s => `${s.year_watched} T${s.season_number}${s.rewatch ? ' again' : ''} ${s.watched_on ?? '-'}`);

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(readFileSync('db/schema.sql', 'utf8'));
  const has = db.prepare("SELECT name FROM pragma_table_info('series_cache')").all().map(c => c.name);
  for (const column of ['season_posters_json', 'season_posters_trakt_json', 'poster_trakt', 'rating_tmdb', 'rating_imdb']) {
    if (!has.includes(column)) db.exec(`ALTER TABLE series_cache ADD COLUMN ${column}`);
  }
  db.exec(`INSERT INTO series_cache (trakt_slug, title, tmdb_id) VALUES ('dark', 'Dark', 7);
    INSERT INTO series_watched (trakt_slug, season_number, year_watched, status_viewed, created_at) VALUES
      ('dark', 1, 2018, 'completed', '2026-12-29 10:00:00'), ('dark', 2, 2026, 'completed', '2026-03-03 10:00:00');
    INSERT INTO series_episodes (trakt_slug, season_number, episode_number, watched_on) VALUES ('dark', 1, 1, '2018-05-05');`);
  cloudflare.env.DB = asD1(db);
});

it('lists a season in every year it was watched, by its own day', async () => {
  expect(await add({ year_watched: 2026, watched_on: '2026-08-01', platform: ' Netflix ' }))
    .toMatchObject({ status: 201, body: { trakt_slug: 'dark', platform: 'Netflix', watched_on: '2026-08-01' } });
  expect((await add({ year_watched: 2022 })).status).toBe(201);
  expect(await list()).toEqual(['2026 T1 again 2026-08-01', '2026 T2 -', '2022 T1 again -', '2018 T1 -']);
  const ids = (await getAllSeries(asD1(db))).map(s => s.id);
  expect(new Set(ids).size).toBe(4);
  expect(db.prepare('SELECT year_watched FROM series_watched WHERE season_number = 1').all()).toHaveLength(1);
});

it('refuses what does not make sense', async () => {
  for (const body of [{ year_watched: 0 }, { year_watched: 2026, watched_on: '2025-01-01' }, { year_watched: 2026, watched_on: 'ayer' }]) {
    expect((await add(body)).status, JSON.stringify(body)).toBe(400);
  }
  expect((await add({ season_number: 3, year_watched: 2026 })).status).toBe(404);
  expect((await add({ year_watched: 2018 })).status).toBe(409);
  await add({ year_watched: 2026 });
  expect((await add({ year_watched: 2026 })).status).toBe(409);
  const plain = await call(POST, { trakt_slug: 'dark', season_number: 1, year_watched: 2026 });
  expect(plain.status).toBe(409);
  expect(plain.body.error).toContain('La volví a ver');
  expect(await list()).toHaveLength(3);
});

it('corrects and deletes a repeat without touching the first time', async () => {
  const { body } = await add({ year_watched: 2026 });
  const id = String(body.id);
  await add({ year_watched: 2022 });
  expect((await call(rewatch.PUT, { year_watched: 2022, platform: '' }, id)).status).toBe(409);
  expect((await call(rewatch.PUT, { year_watched: 2018, platform: '' }, id)).status).toBe(409);
  expect(await call(rewatch.PUT, { year_watched: 2026, watched_on: '2026-02-02', platform: 'Max' }, id))
    .toMatchObject({ status: 200, body: { watched_on: '2026-02-02', platform: 'Max' } });
  // The first time cannot take the year of a repeat, nor go away before them.
  expect((await call(entry.PUT, { year_watched: 2022 }, '1')).status).toBe(409);
  expect((await call(entry.DELETE, {}, '1')).status).toBe(409);
  expect((await call(rewatch.DELETE, {}, id)).status).toBe(200);
  expect((await call(rewatch.DELETE, {}, id)).status).toBe(404);
  expect(await list()).toEqual(['2026 T2 -', '2022 T1 again -', '2018 T1 -']);
  expect((await call(entry.DELETE, {}, '2')).status).toBe(200);
});
