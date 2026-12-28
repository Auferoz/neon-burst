/**
 * Replaces dead Trakt image URLs in movies_cache / series_cache with TMDB ones,
 * matching by the stored tmdb_id. Also fills empty posters and thumbs.
 *
 * Usage: npm run repair-images                      dry run, local D1
 *        npm run repair-images:remote               dry run, remote D1 (only reads)
 *        npm run repair-images:remote -- --apply    writes, after exporting a backup
 *        ... -- --limit N                           only the first N rows per table
 *
 * Only image URLs change: titles, scores, overviews and watched entries are never
 * touched. The Trakt posters stay in poster_trakt / season_posters_trakt_json (migration
 * 0006), which the site tries first; --apply stops if they were not copied there yet.
 * URLs without a TMDB equivalent are left as they are and reported.
 * The report and the backups go to db/image-repair/ (not versioned).
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { batchSql, planMovie, planSeries, seasonsToFetch, toSql } from './imageRepairUtils.js';

const REMOTE = process.argv.includes('--remote');
const APPLY = process.argv.includes('--apply');
const limitIdx = process.argv.indexOf('--limit');
const LIMIT = limitIdx !== -1 ? Number(process.argv[limitIdx + 1]) : null;
if (LIMIT !== null && !(Number.isInteger(LIMIT) && LIMIT > 0)) {
  console.error('--limit needs a positive integer.');
  process.exit(1);
}

const FLAG = REMOTE ? '--remote' : '--local';
const TARGET = REMOTE ? 'remote' : 'local';
const OUT = 'db/image-repair';
const TMDB_API_KEY = process.env.TMDB_API_KEY;
const APPEND_MAX = 20; // TMDB limit for append_to_response

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Runs wrangler without a shell, so quotes in the SQL need no escaping. */
function wrangler(...args) {
  return execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', ...args], {
    encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'],
  });
}

function d1(sql) {
  return JSON.parse(wrangler('execute', 'neon-burst-db', FLAG, '--json', '--command', sql))[0].results;
}

async function tmdb(path, append) {
  const url = `https://api.themoviedb.org/3${path}?api_key=${TMDB_API_KEY}&language=es-ES`
    + `&include_image_language=es,en,null&append_to_response=${append.join(',')}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url).catch(() => null);
    if (res?.ok) return await res.json();
    if (res && res.status !== 429 && res.status < 500) throw new Error(`TMDB ${res.status}`);
    await sleep(attempt * 2000);
  }
  throw new Error('TMDB did not respond');
}

async function fetchSeries(row) {
  const seasons = seasonsToFetch(row).map(n => `season/${n}`);
  const base = ['images', 'aggregate_credits'];
  const data = await tmdb(`/tv/${row.tmdb_id}`, [...base, ...seasons.slice(0, APPEND_MAX - base.length)]);
  for (let i = APPEND_MAX - base.length; i < seasons.length; i += APPEND_MAX) {
    Object.assign(data, await tmdb(`/tv/${row.tmdb_id}`, seasons.slice(i, i + APPEND_MAX)));
  }
  return data;
}

const TABLES = [
  {
    table: 'movies_cache', key: 'tmdb_id', plan: planMovie,
    columns: ['poster', 'thumb', 'fanart', 'logo', 'cast_json', 'images_json'],
    fetch: row => tmdb(`/movie/${row.tmdb_id}`, ['images', 'credits']),
  },
  {
    table: 'series_cache', key: 'trakt_slug', plan: planSeries,
    columns: ['poster', 'thumb', 'fanart', 'logo', 'cast_json', 'images_json', 'seasons_json', 'season_posters_json'],
    fetch: fetchSeries,
  },
];

const csv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** Stops when replacing a poster would lose the only copy of its Trakt URL. */
function assertTraktPostersKept() {
  const pending = (table, column, copy) => d1(
    `SELECT COUNT(*) AS n FROM ${table} WHERE ${column} LIKE '%trakt.tv/images/%' AND COALESCE(${copy}, '') = ''`
  )[0].n;
  const n = pending('movies_cache', 'poster', 'poster_trakt')
    + pending('series_cache', 'poster', 'poster_trakt')
    + pending('series_cache', 'season_posters_json', 'season_posters_trakt_json');
  if (n) throw new Error(`${n} Trakt posters have no copy: apply migration 0006 first. Nothing was written.`);
}

async function main() {
  if (APPLY) assertTraktPostersKept();
  mkdirSync(OUT, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const report = [['table', 'key', 'title', 'column', 'result', 'old', 'new'].join(',')];
  const statements = [];
  const totals = {};

  for (const t of TABLES) {
    const dead = t.columns.map(c => `${c} LIKE '%trakt.tv/images/%'`).join(' OR ');
    const rows = d1(
      `SELECT ${[...new Set([t.key, 'tmdb_id', 'title', ...t.columns])].join(', ')} FROM ${t.table}
       WHERE ${dead} OR COALESCE(poster, '') = '' OR COALESCE(thumb, '') = ''
       ORDER BY title${LIMIT ? ` LIMIT ${LIMIT}` : ''}`
    );
    console.log(`${t.table}: ${rows.length} rows to review (${TARGET})`);

    if (!TMDB_API_KEY) {
      for (const row of rows) report.push([t.table, row[t.key], row.title, '', 'needs TMDB key', row.poster, ''].map(csv).join(','));
      continue;
    }

    for (const [i, row] of rows.entries()) {
      const add = (column, result, old, next = '') => {
        totals[`${t.table}.${column} ${result}`] = (totals[`${t.table}.${column} ${result}`] || 0) + 1;
        report.push([t.table, row[t.key], row.title, column, result, old, next].map(csv).join(','));
      };
      try {
        if (!row.tmdb_id) throw new Error('no tmdb_id');
        const { changes, unresolved } = t.plan(row, await t.fetch(row));
        changes.forEach(c => add(c.column, 'replace', c.old, c.next));
        unresolved.forEach(u => add(u.column, 'no equivalent', u.old));
        statements.push(...toSql(t.table, t.key, row[t.key], changes));
      } catch (e) {
        add('*', `error: ${e.message}`, '');
        console.error(`  ✗ ${row.title}: ${e.message}`);
      }
      if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${rows.length}`);
      await sleep(60);
    }
  }

  const reportPath = `${OUT}/report-${TARGET}-${stamp}.csv`;
  writeFileSync(reportPath, `\uFEFF${report.join('\n')}\n`);
  console.table(totals);
  console.log(`Report: ${reportPath}`);

  if (!TMDB_API_KEY) {
    console.warn('TMDB_API_KEY missing: listed the affected rows only.');
    return;
  }
  if (!APPLY) {
    console.log(`Dry run: nothing was written. ${statements.length} updates ready for ${TARGET}.`);
    return;
  }
  if (!statements.length) return;

  for (const { table } of TABLES) {
    const backup = `${OUT}/backup-${TARGET}-${table}-${stamp}.sql`;
    wrangler('export', 'neon-burst-db', FLAG, '--table', table, '--output', backup);
    if (!existsSync(backup) || !statSync(backup).size) throw new Error(`Empty backup ${backup}: nothing was written.`);
    console.log(`Backup: ${backup}`);
  }

  const batches = batchSql(statements);
  for (const [i, sql] of batches.entries()) {
    wrangler('execute', 'neon-burst-db', FLAG, '--yes', '--json', '--command', sql);
    console.log(`  applied batch ${i + 1}/${batches.length}`);
  }
  console.log(`Done: ${statements.length} updates on ${TARGET}.`);
}

main().catch(e => {
  console.error(e.message);
  process.exit(1);
});
