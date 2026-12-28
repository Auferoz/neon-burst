/**
 * Búsqueda por título en TMDB: limpieza de lo escrito y forma de los resultados,
 * igual para películas y series. Sin imports de astro/cloudflare para poder
 * testearlo con Vitest.
 */

const POSTER_URL = 'https://image.tmdb.org/t/p/w185';
const MAX_TERM = 100;

/** Fila de `/search/movie` o `/search/tv`: cambian los nombres de los campos. */
export interface TmdbSearchRow {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string;
  name?: string;
  original_name?: string;
  first_air_date?: string;
  overview?: string;
  poster_path?: string | null;
}

export interface TmdbSearchHit {
  tmdb_id: number;
  title: string;
  /** Vacío cuando es igual al título. */
  original_title: string;
  year: number | null;
  poster: string;
  overview: string;
}

export interface SeasonOption {
  number: number;
  episode_count: number;
  year: number | null;
}

export function cleanSearchTerm(input: string | null): string {
  return (input || '').trim().replace(/\s+/g, ' ').slice(0, MAX_TERM);
}

/** "Robin Hood 2018" o "Robin Hood (2018)" → título y año. Null si no termina en un año creíble. */
export function splitTrailingYear(term: string): { title: string; year: number } | null {
  const match = term.match(/^(.+?)\s+(?:\((\d{4})\)|(\d{4}))$/);
  if (!match) return null;
  const year = Number(match[2] ?? match[3]);
  return year >= 1900 && year <= new Date().getFullYear() + 5 ? { title: match[1]!, year } : null;
}

export function yearOf(date: string | null | undefined): number | null {
  return Number(date?.slice(0, 4)) || null;
}

export function toSearchResults(rows: TmdbSearchRow[] | undefined): TmdbSearchHit[] {
  return (rows || []).flatMap(row => {
    const original = row.original_title || row.original_name || '';
    const title = row.title || row.name || original;
    if (!row.id || !title) return [];
    return [{
      tmdb_id: row.id,
      title,
      original_title: original === title ? '' : original,
      year: yearOf(row.release_date || row.first_air_date),
      poster: row.poster_path ? POSTER_URL + row.poster_path : '',
      overview: row.overview || '',
    }];
  });
}

/** Temporadas que se pueden registrar: sin los especiales (temporada 0). */
export function toSeasonOptions(
  seasons: Array<{ season_number: number; episode_count: number; air_date?: string | null }> | undefined
): SeasonOption[] {
  return (seasons || [])
    .filter(s => s.season_number > 0)
    .map(s => ({ number: s.season_number, episode_count: s.episode_count || 0, year: yearOf(s.air_date) }))
    .sort((a, b) => a.number - b.number);
}
