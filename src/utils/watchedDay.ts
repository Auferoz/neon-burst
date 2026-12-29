import { isWatchedYear, NO_YEAR } from './watchedYear';

/** Pure rules for the day something was watched. No astro/cloudflare imports. */

export interface MovieDay {
  tmdb_id: number;
  year_watched: number;
  /** `YYYY-MM-DD`, always inside `year_watched`. */
  watched_on: string;
}

const MAX_DAYS = 5000;

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/** A day that contradicts the year would put the movie out of place. */
export function isDayOf(value: unknown, year: number): value is string {
  return isDay(value) && Number(value.slice(0, 4)) === year;
}

export function parseMovieDays(data: unknown): { ok: true; value: MovieDay[] } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const { days } = (data ?? {}) as { days?: unknown };
  if (!Array.isArray(days) || !days.length || days.length > MAX_DAYS) return fail('days debe ser una lista de películas');

  const value: MovieDay[] = [];
  for (const day of days) {
    const { tmdb_id, year_watched, watched_on } = (day ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(tmdb_id) || (tmdb_id as number) <= 0) return fail('Cada película necesita su tmdb_id');
    if (!isWatchedYear(year_watched) || year_watched === NO_YEAR) return fail('year_watched no es un año válido');
    if (!isDayOf(watched_on, year_watched)) return fail('watched_on debe ser AAAA-MM-DD y del mismo año que year_watched');
    value.push({ tmdb_id: tmdb_id as number, year_watched, watched_on });
  }
  return { ok: true, value };
}
