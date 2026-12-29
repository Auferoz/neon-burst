/** Pure rules to keep the stored seasons of a series up to date. No astro/cloudflare imports. */

export interface RefreshEpisode {
  number: number;
  title: string;
  overview: string;
  rating: number;
  runtime: number;
  first_aired: string;
  screenshot: string;
  episode_type: string;
}

export interface RefreshSeason {
  number: number;
  title: string;
  episode_count: number;
  aired_episodes: number;
  rating: number;
  overview: string;
  poster: string;
  episodes: RefreshEpisode[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * An ended show is read daily until a month after its last episode, while names
 * and pictures arrive, and then once a month: some come back with a new season.
 */
const MONTH_MS = 30 * DAY_MS;
/** One request per season: a visit never waits for more than this. */
const MAX_SEASONS = 5;

const hasAired = (e: RefreshEpisode, today: string) => !!e.first_aired && e.first_aired.slice(0, 10) <= today;
/** Placeholder used until an episode has a name. */
const isGenericTitle = (title: string) => /^(tba|(episode|episodio|capítulo)\s+\d+)?$/i.test(title.trim());
const hasGaps = (e: RefreshEpisode) => !e.screenshot || isGenericTitle(e.title);
const latest = (seasons: RefreshSeason[]) => Math.max(0, ...seasons.map(s => s.number));

/** `fetchedAt` is SQLite's UTC `YYYY-MM-DD HH:MM:SS`. */
export function isDetailStale(fetchedAt: string | null, status: string, seasons: RefreshSeason[], now: Date): boolean {
  const fetched = Date.parse(`${(fetchedAt ?? '').replace(' ', 'T')}Z`);
  if (Number.isNaN(fetched)) return true;
  const age = now.getTime() - fetched;
  if (age < DAY_MS) return false;
  if (age > MONTH_MS || !/^(ended|cancell?ed)$/i.test(status.trim())) return true;
  const dates = seasons.flatMap(s => s.episodes).map(e => Date.parse(e.first_aired)).filter(d => !Number.isNaN(d));
  return fetched < Math.max(0, ...dates) + MONTH_MS;
}

/** Seasons worth asking for, newest first. `available` are the numbers TMDB has. */
export function seasonsToRefresh(stored: RefreshSeason[], available: number[], today: string): number[] {
  const last = latest(stored);
  const gaps = new Set(stored.filter(s => s.episodes.some(e => hasAired(e, today) && hasGaps(e))).map(s => s.number));
  return available
    .filter(n => n > 0 && (n >= last || gaps.has(n)))
    .sort((a, b) => b - a)
    .slice(0, MAX_SEASONS);
}

function mergeEpisode<E extends RefreshEpisode>(old: E, fresh: E | undefined, today: string): E {
  if (!fresh) return old;
  return {
    ...old,
    title: isGenericTitle(old.title) && !isGenericTitle(fresh.title) ? fresh.title : old.title,
    overview: old.overview || fresh.overview,
    rating: old.rating || fresh.rating,
    runtime: old.runtime || fresh.runtime,
    screenshot: old.screenshot || fresh.screenshot,
    first_aired: hasAired(old, today) ? old.first_aired : fresh.first_aired || old.first_aired,
  };
}

/**
 * Fills what the stored seasons were missing and adds the new ones, without
 * replacing good data. New episodes only go into the latest stored season:
 * Trakt and TMDB split some anime differently, and an older season that seems
 * to grow is really a later one.
 */
export function mergeSeasons<S extends RefreshSeason>(stored: S[], fresh: S[], today: string): S[] {
  const last = latest(stored);
  const byNumber = new Map(fresh.map(s => [s.number, s]));
  const merged = stored.map(season => {
    const other = byNumber.get(season.number);
    if (!other) return season;
    const found = new Map(other.episodes.map(e => [e.number, e]));
    const known = new Set(season.episodes.map(e => e.number));
    const episodes = season.episodes.map(e => mergeEpisode(e, found.get(e.number), today));
    if (season.number === last) episodes.push(...other.episodes.filter(e => !known.has(e.number)));
    return {
      ...season,
      episode_count: Math.max(season.episode_count, episodes.length),
      rating: season.rating || other.rating,
      overview: season.overview || other.overview,
      poster: season.poster || other.poster,
      episodes: episodes.sort((a, b) => a.number - b.number),
    };
  });
  const added = fresh.filter(s => s.number > last && s.episodes.length > 0);
  return [...merged, ...added]
    .map(s => byNumber.has(s.number) ? { ...s, aired_episodes: s.episodes.filter(e => hasAired(e, today)).length } : s)
    .sort((a, b) => a.number - b.number);
}
