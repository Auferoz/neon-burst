import { isWatchedYear } from './watchedYear';

/** Pure rules for the watched episodes of a season. No astro/cloudflare imports. */

export interface WatchedEpisode {
  number: number;
  /** `YYYY-MM-DD`, or null when it was watched before this record existed. */
  watched_on: string | null;
}

export interface SeasonProgress {
  tmdb_id: number;
  season_number: number;
  year_watched: number;
  platform: string;
  /** Every watched episode of the season, not just the new ones. */
  episodes: WatchedEpisode[];
}

const MAX_EPISODES = 2000;
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;

function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

export function parseSeasonProgress(
  data: unknown
): { ok: true; value: SeasonProgress } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  if (typeof data !== 'object' || data === null) return fail('Datos inválidos');
  const { tmdb_id, season_number, year_watched, platform = '', episodes } = data as Record<string, unknown>;

  if (!isCount(tmdb_id) || !isCount(season_number)) return fail('tmdb_id y season_number son obligatorios');
  if (!isWatchedYear(year_watched)) return fail('year_watched no es un año válido');
  if (typeof platform !== 'string') return fail('platform debe ser texto');
  if (!Array.isArray(episodes) || episodes.length > MAX_EPISODES) return fail('episodes debe ser una lista de episodios');

  const byNumber = new Map<number, WatchedEpisode>();
  for (const episode of episodes) {
    const { number, watched_on = null } = (episode ?? {}) as Record<string, unknown>;
    if (!isCount(number)) return fail('Cada episodio necesita su número');
    if (byNumber.has(number)) return fail(`El episodio ${number} está repetido`);
    if (watched_on !== null && (typeof watched_on !== 'string' || !isDay(watched_on))) {
      return fail(`La fecha del episodio ${number} debe ser AAAA-MM-DD`);
    }
    byNumber.set(number, { number, watched_on });
  }

  return {
    ok: true,
    value: {
      tmdb_id, season_number, year_watched,
      platform: platform.trim(),
      episodes: [...byNumber.values()].sort((a, b) => a.number - b.number),
    },
  };
}

/**
 * State of a season after its episodes change. A season marked as completed by
 * hand stays so while episodes are only added; unmarking one reopens it.
 * `total` is 0 when the season's length is unknown.
 */
export function seasonStatus({ current, before, after, total }: {
  current: string | null;
  before: number[];
  after: number[];
  total: number;
}): string {
  const seen = new Set(after);
  if (total > 0 && Array.from({ length: total }, (_, i) => i + 1).every(n => seen.has(n))) return 'completed';
  if (before.some(n => !seen.has(n))) return 'ongoing';
  return current ?? 'ongoing';
}
