/**
 * Pure helpers for db/repair-images.js and the Trakt sync scripts.
 * Plain JS on purpose, like scoreBackfillUtils.js: these scripts run with plain
 * Node, outside the Astro toolchain. `isDeadImage`/`traktImage` mirror
 * src/utils/mediaImages.ts.
 */

import { sqlQuote } from './scoreBackfillUtils.js';

const TMDB_IMG = 'https://image.tmdb.org/t/p';

/** Trakt stopped serving its image host: every URL returns 404. */
export function isDeadImage(url) {
  try {
    return /(^|\.)trakt\.(tv|us)$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Poster URL from the Trakt API (sometimes without protocol), whatever its host. */
export function traktPoster(url) {
  if (!url) return '';
  return url.startsWith('http') ? url : `https://${url}`;
}

/** Image URL from the Trakt API, or '' when its host is dead. */
export function traktImage(url) {
  const full = traktPoster(url);
  return isDeadImage(full) ? '' : full;
}

const tmdbImage = (path, size) => (path ? `${TMDB_IMG}/${size}${path}` : '');

function parseJson(text, fallback) {
  try {
    return JSON.parse(text) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Collects changes for one row; URLs without a TMDB equivalent go to `unresolved`. */
function collector(row) {
  const changes = [];
  const unresolved = [];
  return {
    changes,
    unresolved,
    /** Plain column: repairs a dead URL and, with `fillEmpty`, a missing one. */
    plain(column, next, fillEmpty = false) {
      const old = row[column] || '';
      if (!isDeadImage(old) && !(fillEmpty && !old)) return;
      if (next) changes.push({ column, old, next, json: false });
      else unresolved.push({ column, old });
    },
    /** URL inside a JSON column. */
    json(column, old, next) {
      if (!isDeadImage(old) || changes.some(c => c.column === column && c.old === old)) return;
      if (next) changes.push({ column, old, next, json: true });
      else unresolved.push({ column, old });
    },
  };
}

function planCommon(row, tmdb, cast) {
  const c = collector(row);
  const { posters = [], backdrops = [], logos = [] } = tmdb.images || {};
  const poster = tmdb.poster_path || posters[0]?.file_path;
  const backdrop = tmdb.backdrop_path || backdrops[0]?.file_path;

  c.plain('poster', tmdbImage(poster, 'w500'), true);
  c.plain('thumb', tmdbImage(backdrop, 'w780'), true);
  c.plain('fanart', tmdbImage(backdrop, 'w1280'));
  c.plain('logo', tmdbImage(logos[0]?.file_path, 'w300'));

  const photos = new Map((cast || []).map(p => [p.id, p.profile_path]));
  for (const person of parseJson(row.cast_json, [])) {
    c.json('cast_json', person.headshot, tmdbImage(photos.get(person.tmdb_id), 'w185'));
  }

  const stored = parseJson(row.images_json, {});
  const lists = {
    poster: [poster, posters, 'w500'],
    fanart: [backdrop, backdrops, 'w1280'],
    thumb: [backdrop, backdrops, 'w780'],
    logo: [null, logos, 'w300'],
    banner: [null, [], ''],
    clearart: [null, [], ''],
  };
  for (const [key, [main, others, size]] of Object.entries(lists)) {
    const paths = [...new Set([main, ...others.map(i => i.file_path)].filter(Boolean))];
    (stored[key] || []).forEach((url, i) => c.json('images_json', url, tmdbImage(paths[i], size)));
  }
  return c;
}

export function planMovie(row, tmdb) {
  const { changes, unresolved } = planCommon(row, tmdb, tmdb.credits?.cast);
  return { changes, unresolved };
}

/** `tmdb` carries each season under its `season/N` key (append_to_response). */
export function planSeries(row, tmdb) {
  const c = planCommon(row, tmdb, tmdb.aggregate_credits?.cast);
  const seasonPoster = n =>
    tmdbImage(tmdb[`season/${n}`]?.poster_path || tmdb.seasons?.find(s => s.season_number === Number(n))?.poster_path, 'w500');

  for (const [n, url] of Object.entries(parseJson(row.season_posters_json, {}))) {
    c.json('season_posters_json', url, seasonPoster(n));
  }
  for (const season of parseJson(row.seasons_json, [])) {
    c.json('seasons_json', season.poster, seasonPoster(season.number));
    const stills = new Map((tmdb[`season/${season.number}`]?.episodes || []).map(e => [e.episode_number, e.still_path]));
    for (const ep of season.episodes || []) {
      c.json('seasons_json', ep.screenshot, tmdbImage(stills.get(ep.number), 'w300'));
    }
  }
  return { changes: c.changes, unresolved: c.unresolved };
}

/** Season numbers whose posters or screenshots are dead. */
export function seasonsToFetch(row) {
  const numbers = new Set();
  for (const [n, url] of Object.entries(parseJson(row.season_posters_json, {}))) {
    if (isDeadImage(url)) numbers.add(Number(n));
  }
  for (const s of parseJson(row.seasons_json, [])) {
    if (isDeadImage(s.poster) || (s.episodes || []).some(e => isDeadImage(e.screenshot))) numbers.add(s.number);
  }
  return [...numbers].sort((a, b) => a - b);
}

// Expression depth is limited in SQLite, so nested replace() calls are chunked.
const REPLACES_PER_STATEMENT = 15;

/**
 * UPDATEs for one row. Every statement only matches the exact old URL, so a
 * value edited in the meantime is never overwritten and re-running is harmless.
 */
export function toSql(table, keyColumn, key, changes) {
  const where = `${keyColumn} = ${typeof key === 'number' ? key : `'${sqlQuote(key)}'`}`;
  const lit = v => `'${sqlQuote(v)}'`;
  const statements = changes.filter(c => !c.json).map(c =>
    `UPDATE ${table} SET ${c.column} = ${lit(c.next)} WHERE ${where} AND COALESCE(${c.column}, '') = ${lit(c.old)};`);

  const byColumn = Map.groupBy(changes.filter(c => c.json), c => c.column);
  for (const [column, list] of byColumn) {
    for (let i = 0; i < list.length; i += REPLACES_PER_STATEMENT) {
      // Quoted on both sides so a URL that is a prefix of another never matches it
      const expr = list.slice(i, i + REPLACES_PER_STATEMENT)
        .reduce((sql, c) => `replace(${sql}, ${lit(`"${c.old}"`)}, ${lit(`"${c.next}"`)})`, column);
      statements.push(`UPDATE ${table} SET ${column} = ${expr} WHERE ${where};`);
    }
  }
  return statements;
}

/** Groups statements so each wrangler call stays under the Windows command limit. */
export function batchSql(statements, maxChars = 20000) {
  const batches = [];
  for (const sql of statements) {
    const last = batches[batches.length - 1];
    if (last !== undefined && last.length + sql.length + 1 <= maxChars) batches[batches.length - 1] = `${last} ${sql}`;
    else batches.push(sql);
  }
  return batches;
}
