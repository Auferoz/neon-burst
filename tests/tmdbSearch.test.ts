import { describe, it, expect } from 'vitest';
import { cleanSearchTerm, splitTrailingYear, toSearchResults, toSeasonOptions } from '../src/utils/tmdbSearch';

describe('cleanSearchTerm', () => {
  it('trims, joins spaces and limits the length', () => {
    expect(cleanSearchTerm('  Dune   parte  dos ')).toBe('Dune parte dos');
    expect(cleanSearchTerm('   ')).toBe('');
    expect(cleanSearchTerm(null)).toBe('');
    expect(cleanSearchTerm('a'.repeat(300))).toHaveLength(100);
  });
});

describe('splitTrailingYear', () => {
  it('separates a year written after the title', () => {
    expect(splitTrailingYear('Robin Hood 2018')).toEqual({ title: 'Robin Hood', year: 2018 });
    expect(splitTrailingYear('Dune (2021)')).toEqual({ title: 'Dune', year: 2021 });
  });

  it('leaves alone titles that are a number or have no year', () => {
    for (const q of ['1917', 'Dune', 'Blade Runner 2049', 'Apollo 13', 'Dune (2021', 'Dune 2021)']) expect(splitTrailingYear(q)).toBeNull();
  });
});

describe('toSearchResults', () => {
  it('maps movies and series to the same shape', () => {
    expect(toSearchResults([
      { id: 1, title: 'Duna', original_title: 'Dune', release_date: '2021-09-15', poster_path: '/a.jpg', overview: 'Arena' },
      { id: 2, name: 'Lupin', original_name: 'Lupin', first_air_date: '', poster_path: null },
    ])).toEqual([
      { tmdb_id: 1, title: 'Duna', original_title: 'Dune', year: 2021, poster: 'https://image.tmdb.org/t/p/w185/a.jpg', overview: 'Arena' },
      { tmdb_id: 2, title: 'Lupin', original_title: '', year: null, poster: '', overview: '' },
    ]);
  });

  it('drops rows without id or title', () => {
    expect(toSearchResults([{ id: 0, title: 'x' }, { id: 3 }, { id: 4, original_name: 'ルパン' }]).map(r => r.title)).toEqual(['ルパン']);
    expect(toSearchResults(undefined)).toEqual([]);
  });
});

describe('toSeasonOptions', () => {
  it('leaves out specials and sorts by number', () => {
    expect(toSeasonOptions([
      { season_number: 2, episode_count: 8, air_date: '2023-01-05' },
      { season_number: 0, episode_count: 4, air_date: null },
      { season_number: 1, episode_count: 10, air_date: null },
    ])).toEqual([
      { number: 1, episode_count: 10, year: null },
      { number: 2, episode_count: 8, year: 2023 },
    ]);
  });
});
