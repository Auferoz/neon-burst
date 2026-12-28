/** Shape of the episode list that the Windows app follows. No astro/cloudflare imports. */

export interface TmdbEpisodeRow {
  episode_number: number;
  name?: string;
  air_date?: string | null;
  runtime?: number | null;
}

export interface ListedEpisode {
  number: number;
  /** Empty while TMDB only has a placeholder. */
  name: string;
  air_date: string | null;
}

export interface EpisodeSeason {
  number: number;
  episode_count: number;
  /** Average length of an episode; 0 when unknown. */
  minutes: number;
  episodes: ListedEpisode[];
}

/** TMDB takes at most 20 extra resources in one request. */
const MAX_APPEND = 20;
const PLACEHOLDER = /^(tba|tbd|(episodio|episode|cap[ií]tulo)\s*\d*)$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const GENRES: Record<string, string> = {
  'Action & Adventure': 'Acción',
  'Sci-Fi & Fantasy': 'Ciencia ficción',
  'War & Politics': 'Bélica',
  Kids: 'Infantil',
  Soap: 'Telenovela',
};

/**
 * Episodes are numbered by their place in the season: a few long anime keep
 * counting from the previous one in TMDB, but watched episodes go from 1 to
 * the season's length.
 */
export function toEpisodeSeason(number: number, rows: TmdbEpisodeRow[] | undefined, fallbackMinutes: number): EpisodeSeason {
  const sorted = [...(rows ?? [])].sort((a, b) => a.episode_number - b.episode_number);
  const lengths = sorted.map(e => e.runtime ?? 0).filter(n => n > 0);
  const average = lengths.length ? lengths.reduce((sum, n) => sum + n, 0) / lengths.length : fallbackMinutes;
  return {
    number,
    episode_count: sorted.length,
    minutes: Math.round(average),
    episodes: sorted.map((e, i) => {
      const name = (e.name ?? '').trim();
      return {
        number: i + 1,
        name: PLACEHOLDER.test(name) ? '' : name,
        air_date: e.air_date && DAY.test(e.air_date) ? e.air_date : null,
      };
    }),
  };
}

/** Season numbers from `from` on, without specials, grouped by request. */
export function seasonsToAsk(seasons: Array<{ season_number: number }> | undefined, from: number): number[][] {
  const wanted = (seasons ?? []).map(s => s.season_number).filter(n => n > 0 && n >= from).sort((a, b) => a - b);
  return Array.from({ length: Math.ceil(wanted.length / MAX_APPEND) }, (_, i) => wanted.slice(i * MAX_APPEND, (i + 1) * MAX_APPEND));
}

export function appendSeasons(numbers: number[]): string {
  return `&append_to_response=${numbers.map(n => `season/${n}`).join(',')}`;
}

/** The first genre in Spanish. For anime, one that says more than "Animación". */
export function mainGenre(genres: Array<{ name: string }> | undefined, anime: boolean): string {
  const names = (genres ?? []).map(g => GENRES[g.name] ?? g.name);
  return (anime ? names.find(n => n !== 'Animación') : undefined) ?? names[0] ?? '';
}
