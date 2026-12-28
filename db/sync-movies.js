/**
 * Sync movies from Trakt API — Fetches movie lists + TMDB posters
 * and caches them in D1.
 *
 * Usage: node db/sync-movies.js [--local | --remote]
 * Default: --local
 */
import { execSync } from 'node:child_process';
import { traktImage, traktPoster } from './imageRepairUtils.js';

const TRAKT_CLIENT_ID = process.env.TRAKT_CLIENT_ID;
const TRAKT_USERNAME = 'Auferoz';
const TRAKT_API_URL = 'https://api.trakt.tv';
const TARGET = process.argv.includes('--remote') ? '--remote' : '--local';

function d1(sql, dbTarget = TARGET) {
  const cmd = `npx wrangler d1 execute neon-burst-db ${dbTarget} --command="${sql.replace(/"/g, '\\"')}"`;
  try {
    return execSync(cmd, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    console.error(`D1 error: ${e.stderr || e.message}`);
    return '';
  }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const esc = (str) => str ? str.replace(/'/g, "''") : '';

// ── Trakt API ──

async function fetchUserMovieLists() {
  const res = await fetch(`${TRAKT_API_URL}/users/${TRAKT_USERNAME}/lists`, {
    headers: {
      'Content-Type': 'application/json',
      'trakt-api-key': TRAKT_CLIENT_ID,
      'trakt-api-version': '2',
      'User-Agent': 'neon-burst/1.0',
    },
  });
  if (!res.ok) throw new Error(`Trakt lists API error: ${res.status}`);
  const lists = await res.json();
  return lists.filter(l => l.ids.slug.startsWith('movies-'));
}

async function fetchListItems(slug) {
  const res = await fetch(
    `${TRAKT_API_URL}/users/${TRAKT_USERNAME}/lists/${slug}/items/movies?extended=full`,
    {
      headers: {
        'Content-Type': 'application/json',
        'trakt-api-key': TRAKT_CLIENT_ID,
        'trakt-api-version': '2',
        'User-Agent': 'neon-burst/1.0',
      },
    }
  );
  if (!res.ok) return [];
  return await res.json();
}

// ── Main ──

async function main() {
  console.log(`Syncing movies from Trakt (${TARGET})...\n`);

  // Create tables
  d1(`CREATE TABLE IF NOT EXISTS movies_lists (
    slug TEXT PRIMARY KEY, description TEXT, item_count INTEGER DEFAULT 0,
    updated_at TEXT DEFAULT (datetime('now'))
  )`);
  d1(`CREATE TABLE IF NOT EXISTS movies_cache (
    trakt_id INTEGER PRIMARY KEY, tmdb_id INTEGER, imdb_id TEXT,
    title TEXT NOT NULL, year INTEGER, released TEXT, runtime INTEGER DEFAULT 0,
    genres TEXT, overview TEXT, rating REAL DEFAULT 0, poster TEXT, thumb TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
  )`);
  d1(`CREATE TABLE IF NOT EXISTS movies_watched (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tmdb_id INTEGER NOT NULL,
    trakt_id INTEGER, trakt_slug TEXT, year_watched INTEGER NOT NULL,
    platform TEXT, source TEXT NOT NULL DEFAULT 'trakt' CHECK (source IN ('trakt', 'manual')),
    listed_at TEXT, created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')), UNIQUE (tmdb_id, year_watched)
  )`);
  d1(`CREATE INDEX IF NOT EXISTS idx_movies_cache_year ON movies_cache(year)`);
  d1(`CREATE INDEX IF NOT EXISTS idx_movies_cache_title ON movies_cache(title)`);
  d1(`CREATE UNIQUE INDEX IF NOT EXISTS idx_movies_cache_tmdb ON movies_cache(tmdb_id)`);
  d1(`CREATE INDEX IF NOT EXISTS idx_movies_watched_year ON movies_watched(year_watched)`);

  // Fetch lists dynamically
  console.log('Fetching Trakt lists...');
  const movieLists = await fetchUserMovieLists();
  console.log(`Found ${movieLists.length} movie lists: ${movieLists.map(l => l.ids.slug).join(', ')}\n`);

  let totalSynced = 0;
  let totalErrors = 0;

  for (const list of movieLists) {
    const slug = list.ids.slug;
    console.log(`\n── ${slug} ──`);

    const items = await fetchListItems(slug);
    console.log(`  ${items.length} movies found`);
    await sleep(300);

    // Upsert list metadata
    d1(`INSERT OR REPLACE INTO movies_lists (slug, description, item_count, updated_at) VALUES ('${esc(slug)}', '${esc(list.description || '')}', ${items.length}, datetime('now'))`);

    for (let i = 0; i < items.length; i++) {
      const m = items[i].movie;
      const title = m.title;

      process.stdout.write(`  [${i + 1}/${items.length}] ${title}... `);

      try {
        const poster = traktImage(m.images?.poster?.[0]);
        const thumb = traktImage(m.images?.fanart?.[0] || m.images?.thumb?.[0]);

        const genres = m.genres?.join(', ') || '';
        const rating = Math.round((m.rating || 0) * 10) / 10;

        const listedAt = items[i].listed_at || '';

        // Promoción: una película cargada a mano tiene un trakt_id provisional
        // negativo. Sin esto el INSERT de abajo choca contra el UNIQUE de
        // tmdb_id y la película se pierde del sync.
        if (m.ids.tmdb) {
          d1(`UPDATE movies_cache SET trakt_id = ${m.ids.trakt}, updated_at = datetime('now') WHERE tmdb_id = ${m.ids.tmdb} AND trakt_id < 0`);
        }

        const sql = `INSERT INTO movies_cache (trakt_id, tmdb_id, imdb_id, title, year, released, runtime, genres, overview, rating, poster, thumb, poster_trakt, updated_at) VALUES (${m.ids.trakt}, ${m.ids.tmdb || 'NULL'}, '${esc(m.ids.imdb || '')}', '${esc(title)}', ${m.year || 'NULL'}, '${esc(m.released || '')}', ${m.runtime || 0}, '${esc(genres)}', '${esc(m.overview || '')}', ${rating}, '${esc(poster)}', '${esc(thumb)}', '${esc(traktPoster(m.images?.poster?.[0]))}', datetime('now')) ON CONFLICT(trakt_id) DO UPDATE SET tmdb_id=excluded.tmdb_id, imdb_id=excluded.imdb_id, title=excluded.title, year=excluded.year, released=excluded.released, runtime=excluded.runtime, genres=excluded.genres, overview=excluded.overview, rating=excluded.rating, poster=COALESCE(NULLIF(excluded.poster, ''), movies_cache.poster), thumb=COALESCE(NULLIF(excluded.thumb, ''), movies_cache.thumb), poster_trakt=COALESCE(NULLIF(excluded.poster_trakt, ''), movies_cache.poster_trakt), updated_at=excluded.updated_at`;

        d1(sql);

        // La lista se lee por JOIN contra movies_watched: sin esto el sync no se ve.
        // El año sale del slug de la lista ('movies-2026' → 2026).
        const yearWatched = Number(slug.replace('movies-', ''));
        if (m.ids.tmdb && yearWatched) {
          d1(`INSERT INTO movies_watched (tmdb_id, trakt_id, trakt_slug, year_watched, listed_at, source) VALUES (${m.ids.tmdb}, ${m.ids.trakt}, '${esc(m.ids.slug || '')}', ${yearWatched}, '${esc(listedAt)}', 'trakt') ON CONFLICT(tmdb_id, year_watched) DO UPDATE SET trakt_id=excluded.trakt_id, trakt_slug=COALESCE(movies_watched.trakt_slug, excluded.trakt_slug), listed_at=excluded.listed_at, source='trakt', updated_at=datetime('now')`);
        }

        totalSynced++;

        const parts = [];
        parts.push(poster ? 'Poster' : 'No Poster');
        parts.push(thumb ? 'Thumb' : 'No Thumb');
        parts.push(`Rating ${rating}`);
        parts.push(m.runtime ? `${m.runtime}m` : 'No Runtime');
        console.log(`OK (${parts.join(', ')})`);
      } catch {
        totalErrors++;
        console.log('ERROR');
      }
    }
  }

  console.log(`\nDone! Synced: ${totalSynced}, Errors: ${totalErrors}, Lists: ${movieLists.length}`);
}

main().catch(console.error);
