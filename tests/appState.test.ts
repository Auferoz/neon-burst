import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, expect, it, vi } from 'vitest';

const cloudflare = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('cloudflare:workers', () => cloudflare);
import { GET, PUT } from '../src/pages/api/app/state';
import { MAX_STATE_BYTES } from '../src/services/appState';

/** The part of D1 that this service uses, over a real SQLite. */
function asD1(sqlite: DatabaseSync): D1Database {
  const statement = (sql: string, values: SQLInputValue[] = []) => ({
    bind: (...next: SQLInputValue[]) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
  });
  return { prepare: (sql: string) => statement(sql) } as unknown as D1Database;
}

async function call(route: typeof PUT, body?: unknown, query = '') {
  const url = new URL(`https://x/api/app/state${query}`);
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  const request = new Request(url, { method: 'PUT', body: text });
  const res = await route({ request, url } as unknown as Parameters<typeof PUT>[0]);
  return { status: res.status, cache: res.headers.get('Cache-Control'), body: await res.json() as any };
}

beforeEach(() => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('db/migrations/0011_app_state.sql', 'utf8'));
  cloudflare.env.DB = asD1(db);
});

it('starts empty and keeps what the first computer sends', async () => {
  expect(await call(GET)).toEqual({ status: 200, cache: 'no-store', body: { revision: 0, data: null } });
  expect(await call(PUT, { revision: 0, data: { a: 'ñ "1"' } })).toMatchObject({ status: 200, body: { revision: 1 } });
  expect((await call(GET)).body).toEqual({ revision: 1, data: { a: 'ñ "1"' } });
});

it('never lets an old copy replace a newer one', async () => {
  await call(PUT, { revision: 0, data: { a: 1 } });
  expect(await call(PUT, { revision: 0, data: { a: 2 } })).toMatchObject({ status: 409, body: { revision: 1 } });
  expect(await call(PUT, { revision: 7, data: { a: 2 } })).toMatchObject({ status: 409, body: { revision: 1 } });
  expect((await call(GET)).body.data).toEqual({ a: 1 });
  expect(await call(PUT, { revision: 1, data: { a: 2 } })).toMatchObject({ status: 200, body: { revision: 2 } });
});

it('takes only one of two computers that save at once', async () => {
  await call(PUT, { revision: 0, data: { a: 1 } });
  const both = await Promise.all([call(PUT, { revision: 1, data: { a: 2 } }), call(PUT, { revision: 1, data: { a: 3 } })]);
  expect(both.map(r => r.status).sort()).toEqual([200, 409]);
});

it('answers only the revision when nothing changed', async () => {
  await call(PUT, { revision: 0, data: { a: 1 } });
  expect((await call(GET, undefined, '?since=1')).body).toEqual({ revision: 1 });
  // An older or a newer number is not the same copy.
  for (const since of ['0', '2', 'x', '']) {
    expect((await call(GET, undefined, `?since=${since}`)).body).toEqual({ revision: 1, data: { a: 1 } });
  }
});

it('refuses what is not a state', async () => {
  for (const body of ['nope', '[]', { data: {} }, { revision: -1, data: {} }, { revision: 1.5, data: {} }, { revision: '0', data: {} },
    { revision: 0 }, { revision: 0, data: null }, { revision: 0, data: [] }, { revision: 0, data: 'x' }]) {
    expect((await call(PUT, body)).status).toBe(400);
  }
  expect((await call(PUT, { revision: 0, data: { a: 'ñ'.repeat(MAX_STATE_BYTES / 2) } })).status).toBe(413);
  expect((await call(GET)).body.revision).toBe(0);
});

it('has the same table in the schema and in the migration', () => {
  const table = (file: string) => readFileSync(file, 'utf8').replaceAll('\r', '').match(/CREATE TABLE IF NOT EXISTS app_state \([^;]+;/)?.[0];
  expect(table('db/schema.sql')).toBe(table('db/migrations/0011_app_state.sql'));
});
