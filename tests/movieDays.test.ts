import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cloudflare = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('cloudflare:workers', () => cloudflare);
import { POST } from '../src/pages/api/movies/index';
import { PUT } from '../src/pages/api/movies/days';
import { getAllMovies, updateMovieEntry } from '../src/services/moviesService';

let db: DatabaseSync;
let d1: D1Database;

/** The part of D1 that these services use, over a real SQLite. */
function asD1(sqlite: DatabaseSync): D1Database {
  const statement = (sql: string, values: SQLInputValue[] = []) => ({
    bind: (...next: SQLInputValue[]) => statement(sql, next),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
  });
  return { prepare: (sql: string) => statement(sql) } as unknown as D1Database;
}

function movie(id: number, year: number, listed: string, day: string | null = null) {
  db.prepare('INSERT OR IGNORE INTO movies_cache (trakt_id, tmdb_id, title) VALUES (?, ?, ?)').run(id, id, `M${id}`);
  db.prepare('INSERT INTO movies_watched (tmdb_id, year_watched, listed_at, watched_on) VALUES (?, ?, ?, ?)').run(id, year, listed, day);
}
const list = async () => (await getAllMovies(d1)).map(m => m.tmdb_id);
const send = async (route: typeof PUT, body: unknown) => {
  const request = new Request('https://x/api/movies', { method: 'POST', body: JSON.stringify(body) });
  const res = await route({ request } as Parameters<typeof PUT>[0]);
  return { status: res.status, body: await res.json() as Record<string, unknown> };
};

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(readFileSync('db/schema.sql', 'utf8'));
  const has = db.prepare("SELECT name FROM pragma_table_info('movies_cache')").all().map(c => c.name);
  for (const column of ['poster_trakt', 'rating_tmdb', 'rating_imdb']) {
    if (!has.includes(column)) db.exec(`ALTER TABLE movies_cache ADD COLUMN ${column}`);
  }
  d1 = asD1(db);
  cloudflare.env.DB = d1;
});

describe('the day a movie was watched', () => {
  it('puts the last watched first, or the last added when the day is unknown', async () => {
    movie(1, 2026, '2026-12-29 15:50:06', '2026-05-13');
    movie(2, 2026, '2026-08-16 00:10:18');
    movie(3, 2026, '2026-03-01T10:00:00.000Z');
    movie(4, 2026, '');
    movie(5, 2025, '2026-12-29 16:00:00', '2025-12-31');
    expect(await list()).toEqual([2, 1, 3, 4, 5]);
  });

  it('is filled in only where it is missing', async () => {
    movie(1, 2019, '2026-12-29 15:50:06');
    movie(1, 2022, '2026-12-29 15:50:06');
    movie(2, 2019, '2026-12-29 15:50:07', '2019-03-03');
    const days = [
      { tmdb_id: 1, year_watched: 2019, watched_on: '2019-02-03' },
      { tmdb_id: 2, year_watched: 2019, watched_on: '2019-01-01' },
      { tmdb_id: 9, year_watched: 2019, watched_on: '2019-01-01' },
    ];
    expect(await send(PUT, { days })).toEqual({ status: 200, body: { saved: 1 } });
    expect(await send(PUT, { days })).toEqual({ status: 200, body: { saved: 0 } });
    const rows = db.prepare('SELECT tmdb_id, year_watched, watched_on FROM movies_watched ORDER BY id').all();
    expect(rows.map(r => [r.tmdb_id, r.year_watched, r.watched_on]))
      .toEqual([[1, 2019, '2019-02-03'], [1, 2022, null], [2, 2019, '2019-03-03']]);
  });

  it('refuses days that are wrong or of another year, and saves none', async () => {
    movie(1, 2019, '2026-12-29 15:50:06');
    const good = { tmdb_id: 1, year_watched: 2019, watched_on: '2019-02-03' };
    for (const bad of [
      { ...good, watched_on: '2020-02-03' }, { ...good, watched_on: '2019-02-30' }, { ...good, watched_on: null },
      { ...good, year_watched: 0 }, { ...good, tmdb_id: '1' }, null,
    ]) expect((await send(PUT, { days: [good, bad] })).status, JSON.stringify(bad)).toBe(400);
    for (const body of [null, {}, { days: [] }]) expect((await send(PUT, body)).status).toBe(400);
    expect((await getAllMovies(d1))[0].watched_on).toBeNull();
  });

  it('is kept when adding a movie, and dropped when its year changes', async () => {
    db.prepare("INSERT INTO movies_cache (trakt_id, tmdb_id, title) VALUES (-603, 603, 'The Matrix')").run();
    const body = { query: 'https://www.themoviedb.org/movie/603', year_watched: 2019 };
    expect((await send(POST, { ...body, watched_on: '2018-05-05' })).status).toBe(400);
    expect(await send(POST, { ...body, watched_on: '2019-05-05' })).toMatchObject({ status: 201, body: { watched_on: '2019-05-05' } });
    const { watched_id } = (await getAllMovies(d1))[0];
    await updateMovieEntry(d1, watched_id, { year_watched: 2019, platform: 'Cine' });
    expect((await getAllMovies(d1))[0].watched_on).toBe('2019-05-05');
    await updateMovieEntry(d1, watched_id, { year_watched: 2020 });
    expect((await getAllMovies(d1))[0]).toMatchObject({ year_watched: 2020, watched_on: null });
  });
});
