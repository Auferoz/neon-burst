import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, it, expect } from 'vitest';
import { batchSql, planMovie, planSeries, seasonsToFetch, toSql, traktImage } from '../db/imageRepairUtils.js';

const dead = (id: string) => `https://media.trakt.tv/images/${id}.jpg.webp`;
const IMG = 'https://image.tmdb.org/t/p';

const seriesRow = {
  trakt_slug: "it's-a-show", poster: dead('p'), thumb: `${IMG}/w780/own.jpg`, fanart: '', logo: dead('l'),
  cast_json: JSON.stringify([
    { name: "Conan O'Brien", headshot: dead('h1'), tmdb_id: 11 },
    { name: 'No photo', headshot: dead('h2'), tmdb_id: 12 },
  ]),
  images_json: JSON.stringify({ poster: [dead('p')], fanart: [], banner: [dead('b')] }),
  season_posters_json: JSON.stringify({ 1: dead('s1'), 2: `${IMG}/w500/ok.jpg` }),
  seasons_json: JSON.stringify([
    { number: 1, title: 'Kept', poster: dead('s1'), episodes: [
      { number: 2, title: 'E2', screenshot: dead('e2') }, { number: 1, title: 'E1', screenshot: dead('e1') },
    ] },
    { number: 2, title: 'Fine', poster: '', episodes: [] },
  ]),
};
const seriesTmdb = {
  poster_path: '/P.jpg', backdrop_path: '/B.jpg',
  images: { posters: [{ file_path: '/other.jpg' }], logos: [{ file_path: '/L.png' }] },
  aggregate_credits: { cast: [{ id: 12, profile_path: null }, { id: 11, profile_path: '/H.jpg' }] },
  'season/1': { poster_path: '/S1.jpg', episodes: [{ episode_number: 1, still_path: '/E1.jpg' }, { episode_number: 2, still_path: '/E2.jpg' }] },
};

describe('migration 0006 followed by the repair', () => {
  it('keeps the Trakt posters apart and leaves TMDB ones as the fallback', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE movies_cache (tmdb_id INTEGER, poster TEXT);
      CREATE TABLE series_cache (trakt_slug TEXT, poster TEXT, season_posters_json TEXT);`);
    db.prepare('INSERT INTO movies_cache VALUES (1, ?), (2, ?)').run(dead('m'), `${IMG}/w500/own.jpg`);
    db.prepare('INSERT INTO series_cache VALUES (?, ?, ?)')
      .run(seriesRow.trakt_slug, seriesRow.poster, seriesRow.season_posters_json);

    db.exec(readFileSync('db/migrations/0006_trakt_posters.sql', 'utf8'));
    const { changes } = planSeries(seriesRow, seriesTmdb);
    const stored = changes.filter(c => ['poster', 'season_posters_json'].includes(c.column));
    for (const sql of toSql('series_cache', 'trakt_slug', seriesRow.trakt_slug, stored)) db.exec(sql);

    expect(db.prepare('SELECT * FROM series_cache').get()).toMatchObject({
      poster: `${IMG}/w500/P.jpg`,
      poster_trakt: dead('p'),
      season_posters_json: JSON.stringify({ 1: `${IMG}/w500/S1.jpg`, 2: `${IMG}/w500/ok.jpg` }),
      season_posters_trakt_json: seriesRow.season_posters_json,
    });
    const movies = db.prepare('SELECT poster_trakt FROM movies_cache ORDER BY tmdb_id').all();
    expect(movies.map(m => m.poster_trakt)).toEqual([dead('m'), null]);
  });
});

describe('planMovie', () => {
  it('replaces dead URLs, fills empty ones and keeps working ones', () => {
    const row = { poster: dead('p'), thumb: '', fanart: `${IMG}/w1280/keep.jpg`, logo: '' };
    const { changes, unresolved } = planMovie(row, { poster_path: '/P.jpg', backdrop_path: '/B.jpg' });
    expect(changes).toEqual([
      { column: 'poster', old: dead('p'), next: `${IMG}/w500/P.jpg`, json: false },
      { column: 'thumb', old: '', next: `${IMG}/w780/B.jpg`, json: false },
    ]);
    expect(unresolved).toEqual([]);
  });

  it('reports a dead URL that TMDB cannot replace instead of blanking it', () => {
    const { changes, unresolved } = planMovie({ poster: dead('p'), thumb: 'https://a.b/t.jpg' }, {});
    expect(changes).toEqual([]);
    expect(unresolved).toEqual([{ column: 'poster', old: dead('p') }]);
  });
});

describe('planSeries', () => {
  it('matches cast by id and episodes by number', () => {
    const { changes, unresolved } = planSeries(seriesRow, seriesTmdb);
    const next = (column: string, id: string) => changes.find(c => c.column === column && c.old === dead(id))?.next;
    expect(next('cast_json', 'h1')).toBe(`${IMG}/w185/H.jpg`);
    expect(next('season_posters_json', 's1')).toBe(`${IMG}/w500/S1.jpg`);
    expect(next('seasons_json', 'e1')).toBe(`${IMG}/w300/E1.jpg`);
    expect(next('seasons_json', 'e2')).toBe(`${IMG}/w300/E2.jpg`);
    expect(unresolved.map(u => u.old)).toEqual([dead('h2'), dead('b')]);
  });

  it('only fetches seasons with dead images', () => {
    expect(seasonsToFetch(seriesRow)).toEqual([1]);
  });
});

describe('generated SQL', () => {
  function setup() {
    const db = new DatabaseSync(':memory:');
    const cols = Object.keys(seriesRow);
    db.exec(`CREATE TABLE series_cache (${cols.map(c => `${c} TEXT`).join(', ')})`);
    const insert = db.prepare(`INSERT INTO series_cache VALUES (${cols.map(() => '?').join(', ')})`);
    insert.run(...Object.values(seriesRow));
    insert.run(...Object.values({ ...seriesRow, trakt_slug: 'other' }));
    const read = (slug: string) => db.prepare('SELECT * FROM series_cache WHERE trakt_slug = ?').get(slug) as typeof seriesRow;
    return { db, read };
  }
  const sql = toSql('series_cache', 'trakt_slug', seriesRow.trakt_slug, planSeries(seriesRow, seriesTmdb).changes);

  it('changes only the image URLs of that row and can run twice', () => {
    const { db, read } = setup();
    for (let i = 0; i < 2; i++) sql.forEach(s => db.exec(s));

    const row = read(seriesRow.trakt_slug);
    expect(row.poster).toBe(`${IMG}/w500/P.jpg`);
    expect(row.thumb).toBe(seriesRow.thumb);
    const [season] = JSON.parse(row.seasons_json);
    expect(season).toEqual({ number: 1, title: 'Kept', poster: `${IMG}/w500/S1.jpg`, episodes: [
      { number: 2, title: 'E2', screenshot: `${IMG}/w300/E2.jpg` }, { number: 1, title: 'E1', screenshot: `${IMG}/w300/E1.jpg` },
    ] });
    expect(JSON.parse(row.cast_json)[0].name).toBe("Conan O'Brien");
    expect({ ...read('other') }).toEqual({ ...seriesRow, trakt_slug: 'other' });
  });

  it('does not overwrite a poster that changed after the dry run', () => {
    const { db, read } = setup();
    db.prepare('UPDATE series_cache SET poster = ?').run('https://mine/x.jpg');
    sql.forEach(s => db.exec(s));
    expect(read(seriesRow.trakt_slug).poster).toBe('https://mine/x.jpg');
  });
});

describe('batchSql', () => {
  it('keeps the order and the size limit', () => {
    expect(batchSql(['aaaa', 'bbbb', 'cccc'], 9)).toEqual(['aaaa bbbb', 'cccc']);
  });
});

describe('traktImage', () => {
  it('returns nothing for the dead host', () => {
    expect(traktImage('media.trakt.tv/images/x.jpg')).toBe('');
    expect(traktImage('img.example.com/x.jpg')).toBe('https://img.example.com/x.jpg');
  });
});
