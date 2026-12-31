/** Movies to watch (movies_wanted). A movie leaves the list when it is added as watched. */

import type { TmdbMoviePreview } from './tmdbMovies';

export interface WantedMovie extends TmdbMoviePreview {
  added_at: string;
}

export async function getWantedMovies(db: D1Database): Promise<WantedMovie[]> {
  const { results } = await db.prepare(
    'SELECT tmdb_id, title, year, released, poster, overview, added_at FROM movies_wanted ORDER BY added_at DESC, title'
  ).all<WantedMovie>();
  return results || [];
}

/** Adding it twice changes nothing. */
export async function addWantedMovie(db: D1Database, movie: TmdbMoviePreview): Promise<void> {
  await db.prepare(
    `INSERT INTO movies_wanted (tmdb_id, title, year, released, poster, overview) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(tmdb_id) DO NOTHING`
  ).bind(movie.tmdb_id, movie.title, movie.year, movie.released, movie.poster, movie.overview).run();
}

export async function dropWantedMovie(db: D1Database, tmdbId: number): Promise<boolean> {
  const result = await db.prepare('DELETE FROM movies_wanted WHERE tmdb_id = ?').bind(tmdbId).run();
  return (result.meta.changes ?? 0) > 0;
}
