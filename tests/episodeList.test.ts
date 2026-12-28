import { describe, it, expect } from 'vitest';
import { appendSeasons, mainGenre, seasonsToAsk, toEpisodeSeason } from '../src/utils/episodeList';

describe('toEpisodeSeason', () => {
  it('numbers episodes by their place, as the watched ones are stored', () => {
    expect(toEpisodeSeason(2, [
      { episode_number: 63, name: 'Episodio 63', air_date: null, runtime: null },
      { episode_number: 62, name: 'Laboon', air_date: '2001-03-21', runtime: 24 },
    ], 25)).toEqual({ number: 2, episode_count: 2, minutes: 24, episodes: [
      { number: 1, name: 'Laboon', air_date: '2001-03-21' },
      { number: 2, name: '', air_date: null },
    ] });
  });

  it('uses the show length when episodes have none, and ignores odd dates', () => {
    const season = toEpisodeSeason(1, [{ episode_number: 1, name: 'TBA', air_date: '' }], 45);
    expect(season).toEqual({ number: 1, episode_count: 1, minutes: 45, episodes: [{ number: 1, name: '', air_date: null }] });
    expect(toEpisodeSeason(1, undefined, 0)).toEqual({ number: 1, episode_count: 0, minutes: 0, episodes: [] });
  });

  it('rounds the average length', () => {
    const rows = [40, 45, 50, 44].map((runtime, i) => ({ episode_number: i + 1, name: `E${i}`, air_date: '2020-01-01', runtime }));
    expect(toEpisodeSeason(1, rows, 0).minutes).toBe(45);
  });
});

describe('seasonsToAsk', () => {
  it('skips specials and earlier seasons, twenty at a time', () => {
    const all = Array.from({ length: 45 }, (_, i) => ({ season_number: i }));
    const groups = seasonsToAsk(all, 3);
    expect(groups.map(g => g.length)).toEqual([20, 20, 2]);
    expect(groups[0]![0]).toBe(3);
    expect(groups[2]).toEqual([43, 44]);
    expect(seasonsToAsk(undefined, 1)).toEqual([]);
  });

  it('is asked to TMDB in one go', () => {
    expect(appendSeasons([9, 10])).toBe('&append_to_response=season/9,season/10');
  });
});

describe('mainGenre', () => {
  it('prefers what tells an anime apart and translates TMDB mixed genres', () => {
    expect(mainGenre([{ name: 'Animación' }, { name: 'Action & Adventure' }], true)).toBe('Acción');
    expect(mainGenre([{ name: 'Animación' }, { name: 'Comedia' }], false)).toBe('Animación');
    expect(mainGenre([{ name: 'Animación' }], true)).toBe('Animación');
    expect(mainGenre(undefined, false)).toBe('');
  });
});
