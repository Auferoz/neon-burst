import { isDayOf } from './watchedDay';
import { NO_YEAR, parseWatchedYear } from './watchedYear';

/** Pure rules for a season watched again. No astro/cloudflare imports. */

export interface RewatchData {
  /** Never "no year": without one there is nothing to tell it from the first time. */
  year_watched: number;
  watched_on: string | null;
  platform: string;
}

export function parseRewatch(data: unknown): { ok: true; value: RewatchData } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const { year_watched, watched_on, platform = '' } = (data ?? {}) as Record<string, unknown>;
  const year = parseWatchedYear(year_watched);
  if (year === null || year === NO_YEAR) return fail('Escribe el año en que la volviste a ver');
  const day = watched_on || null;
  if (day !== null && !isDayOf(day, year)) return fail(`El día debe ser una fecha de ${year}`);
  if (typeof platform !== 'string') return fail('platform debe ser texto');
  return { ok: true, value: { year_watched: year, watched_on: day as string | null, platform: platform.trim() } };
}
