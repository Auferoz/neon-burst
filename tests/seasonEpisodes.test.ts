import { describe, it, expect } from 'vitest';
import { parseSeasonProgress, seasonStatus } from '../src/utils/seasonEpisodes';

const body = {
  tmdb_id: 60625, season_number: 9, year_watched: 2026, platform: ' Max ',
  episodes: [{ number: 4, watched_on: '2026-12-28' }, { number: 1, watched_on: null }],
};

describe('parseSeasonProgress', () => {
  it('accepts a whole season and sorts it', () => {
    expect(parseSeasonProgress(body)).toEqual({ ok: true, value: {
      tmdb_id: 60625, season_number: 9, year_watched: 2026, platform: 'Max',
      episodes: [{ number: 1, watched_on: null }, { number: 4, watched_on: '2026-12-28' }],
    } });
    expect(parseSeasonProgress({ ...body, episodes: [], platform: undefined }).ok).toBe(true);
  });

  it('refuses anything that is not a season', () => {
    const bad = [
      null, [], { ...body, tmdb_id: '60625' }, { ...body, season_number: 0 }, { ...body, year_watched: 26 },
      { ...body, episodes: undefined }, { ...body, episodes: [4] }, { ...body, episodes: [{ number: 0 }] },
      { ...body, episodes: [{ number: 1.5 }] }, { ...body, episodes: [{ number: 1, watched_on: '28/12/2026' }] },
      { ...body, episodes: [{ number: 1 }, { number: 1 }] }, { ...body, platform: 7 },
      { ...body, episodes: Array.from({ length: 2001 }, (_, i) => ({ number: i + 1 })) },
    ];
    for (const data of bad) expect(parseSeasonProgress(data).ok, JSON.stringify(data)?.slice(0, 80)).toBe(false);
  });
});

describe('seasonStatus', () => {
  it('starts as ongoing and ends as completed', () => {
    expect(seasonStatus({ current: null, before: [], after: [1], total: 3 })).toBe('ongoing');
    expect(seasonStatus({ current: 'ongoing', before: [1], after: [1, 2], total: 3 })).toBe('ongoing');
    expect(seasonStatus({ current: 'ongoing', before: [1, 2], after: [1, 2, 3], total: 3 })).toBe('completed');
  });

  it('needs every episode, not just the last one', () => {
    expect(seasonStatus({ current: null, before: [], after: [3], total: 3 })).toBe('ongoing');
    expect(seasonStatus({ current: null, before: [], after: [1, 2, 4], total: 3 })).toBe('ongoing');
  });

  it('goes back to ongoing only when an episode is unmarked', () => {
    expect(seasonStatus({ current: 'completed', before: [1, 2, 3], after: [1, 2], total: 3 })).toBe('ongoing');
    expect(seasonStatus({ current: 'completed', before: [], after: [1], total: 3 })).toBe('completed');
    expect(seasonStatus({ current: 'completed', before: [1], after: [1, 2], total: 3 })).toBe('completed');
    expect(seasonStatus({ current: 'completed', before: [], after: [], total: 3 })).toBe('completed');
  });

  it('never completes a season whose length is unknown', () => {
    expect(seasonStatus({ current: null, before: [], after: [1], total: 0 })).toBe('ongoing');
  });
});
