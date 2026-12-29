import { describe, it, expect } from 'vitest';
import { NO_YEAR, isWatchedYear, parseWatchedYear, watchedYearLabel } from '../src/utils/watchedYear';
import { parseSeasonProgress } from '../src/utils/seasonEpisodes';
import { validateMovieWatchedUpdate } from '../src/services/movieScores';

describe('isWatchedYear', () => {
  it('accepts a year or no year at all', () => {
    for (const year of [1900, 2017, 2026, NO_YEAR]) expect(isWatchedYear(year), String(year)).toBe(true);
  });

  it('refuses everything else', () => {
    for (const year of [-1, 1, 26, 1899, 10000, 2024.5, NaN, '2024', '', null, undefined, false, []]) {
      expect(isWatchedYear(year), String(year)).toBe(false);
    }
  });
});

describe('parseWatchedYear', () => {
  it('also takes a year written as text', () => {
    expect(parseWatchedYear('2024')).toBe(2024);
    expect(parseWatchedYear('0')).toBe(NO_YEAR);
    expect(parseWatchedYear(2024)).toBe(2024);
  });

  it('never takes a missing year for "no year"', () => {
    for (const year of ['', '  ', null, undefined, false, [], 'abc', '26']) {
      expect(parseWatchedYear(year), String(year)).toBeNull();
    }
  });
});

describe('watchedYearLabel', () => {
  it('names the group without a year', () => {
    expect(watchedYearLabel(2024)).toBe('2024');
    expect(watchedYearLabel(NO_YEAR)).toBe('Sin año');
  });
});

describe('saving without a year', () => {
  it('is allowed for seasons and movies', () => {
    expect(parseSeasonProgress({ tmdb_id: 1, season_number: 1, year_watched: NO_YEAR, episodes: [{ number: 1 }] }).ok).toBe(true);
    expect(validateMovieWatchedUpdate({ year_watched: NO_YEAR })).toEqual({ ok: true, value: { year_watched: NO_YEAR } });
  });
});
