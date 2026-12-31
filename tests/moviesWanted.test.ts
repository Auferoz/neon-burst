import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, expect, it, vi } from 'vitest';

const cloudflare = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
const tmdb = vi.hoisted(() => ({ preview: null as unknown }));
vi.mock('cloudflare:workers', () => cloudflare);
vi.mock('../src/services/tmdbMovies', async original => ({
  ...await original<object>(),
  fetchTmdbMoviePreview: async () => tmdb.preview,
}));
import { DELETE, GET, POST } from '../src/pages/api/movies/wanted';
import * as movies from '../src/pages/api/movies/index';
import * as entry from '../src/pages/api/movies/[id]';

let db: DatabaseSync;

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

async function call(route: typeof POST, body?: unknown, id = '') {
  const url = new URL(`https://x/api/movies/wanted?tmdb_id=${id}`);
  const request = new Request(url, { method: 'POST', body: JSON.stringify(body ?? {}) });
  const res = await route({ request, url, params: { id } } as unknown as Parameters<typeof POST>[0]);
  return { status: res.status, body: await res.json() as any };
}
const wanted = async () => (await call(GET)).body.map((m: { title: string }) => m.title);

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(readFileSync('db/schema.sql', 'utf8'));
  const has = db.prepare("SELECT name FROM pragma_table_info('movies_cache')").all().map(c => c.name);
  for (const column of ['poster_trakt', 'rating_tmdb', 'rating_imdb']) {
    if (!has.includes(column)) db.exec(`ALTER TABLE movies_cache ADD COLUMN ${column}`);
  }
  db.exec("INSERT INTO movies_cache (trakt_id, tmdb_id, title) VALUES (5, 5, 'Heat')");
  tmdb.preview = { tmdb_id: 5, title: 'Heat', year: 1995, released: '1995-12-15', poster: 'p', overview: 'o' };
  cloudflare.env.DB = asD1(db);
});

it('keeps a movie to watch once, and drops it when asked', async () => {
  expect((await call(POST, { tmdb_id: 5 })).status).toBe(201);
  expect((await call(POST, { tmdb_id: 5 })).status).toBe(201);
  expect(await wanted()).toEqual(['Heat']);
  expect((await call(DELETE, {}, '5')).status).toBe(200);
  expect((await call(DELETE, {}, '5')).status).toBe(404);
  expect(await wanted()).toEqual([]);
});

it('says what is wrong instead of saving half a movie', async () => {
  for (const id of [0, -1, 'x', undefined]) expect((await call(POST, { tmdb_id: id })).status).toBe(400);
  tmdb.preview = null;
  expect((await call(POST, { tmdb_id: 5 })).status).toBe(502);
  expect(await wanted()).toEqual([]);
});

it('leaves the list once it is watched', async () => {
  await call(POST, { tmdb_id: 5 });
  const added = await call(movies.POST, { query: 'https://www.themoviedb.org/movie/5', year_watched: 2026, watched_on: '2026-12-31' });
  expect(added.status).toBe(201);
  expect(await wanted()).toEqual([]);
});

it('corrects the day of a movie, always inside its year', async () => {
  db.exec("INSERT INTO movies_watched (id, tmdb_id, year_watched, watched_on) VALUES (9, 5, 2025, '2025-03-01')");
  const row = () => db.prepare('SELECT year_watched AS y, watched_on AS d FROM movies_watched').get();
  expect((await call(entry.PUT, { year_watched: 2026, watched_on: '2026-04-05' }, '9')).status).toBe(200);
  expect(row()).toEqual({ y: 2026, d: '2026-04-05' });
  for (const body of [{ year_watched: 2026, watched_on: '2025-01-01' }, { watched_on: '2026-01-01' }, { year_watched: 2026, watched_on: 'x' }]) {
    expect((await call(entry.PUT, body, '9')).status).toBe(400);
  }
  expect(row()).toEqual({ y: 2026, d: '2026-04-05' });
  expect((await call(entry.PUT, { year_watched: 2026, watched_on: null }, '9')).status).toBe(200);
  expect(row()).toEqual({ y: 2026, d: null });
});
