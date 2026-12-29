import { describe, it, expect } from 'vitest';
import { isDetailStale, mergeSeasons, seasonsToRefresh, type RefreshSeason } from '../src/utils/seasonRefresh';

const NOW = new Date('2026-12-29T12:00:00Z');
const TODAY = '2026-12-29';

const episode = (number: number, over = {}) => ({
  number, title: `Real title ${number}`, overview: 'Text', rating: 8, runtime: 24,
  first_aired: '2026-05-25T03:00:00.000Z', screenshot: `shot-${number}.jpg`, episode_type: 'standard', ...over,
});
const season = (number: number, episodes = [episode(1)], over = {}): RefreshSeason => ({
  number, title: `Season ${number}`, episode_count: episodes.length, aired_episodes: episodes.length,
  rating: 8, overview: 'Text', poster: `poster-${number}.jpg`, episodes, ...over,
});

describe('isDetailStale', () => {
  const seasons = [season(1)];

  it('checks a show on air at most once a day', () => {
    expect(isDetailStale('2026-12-28 11:00:00', 'returning series', seasons, NOW)).toBe(true);
    expect(isDetailStale('2026-12-29 01:00:00', 'returning series', seasons, NOW)).toBe(false);
  });

  it('checks an ended show once a month, or daily when its last episode is recent', () => {
    const recent = [season(1, [episode(1, { first_aired: '2026-12-20' })])];
    expect(isDetailStale('2026-12-15 00:00:00', 'ended', seasons, NOW)).toBe(false);
    expect(isDetailStale('2026-11-15 00:00:00', 'ended', seasons, NOW)).toBe(true);
    expect(isDetailStale('2026-12-25 00:00:00', 'canceled', recent, NOW)).toBe(true);
    expect(isDetailStale('2026-12-25 00:00:00', 'ended', [season(1, [episode(1, { first_aired: '' })])], NOW)).toBe(false);
  });

  it('checks when the date is missing or unreadable', () => {
    expect(isDetailStale(null, 'returning series', seasons, NOW)).toBe(true);
    expect(isDetailStale('nope', 'returning series', seasons, NOW)).toBe(true);
  });
});

describe('seasonsToRefresh', () => {
  it('asks for the latest season, new ones and aired ones with gaps', () => {
    const stored = [season(1), season(2, [episode(1, { screenshot: '' })]), season(3), season(4)];
    expect(seasonsToRefresh(stored, [0, 1, 2, 3, 4, 5], TODAY)).toEqual([5, 4, 2]);
  });

  it('ignores gaps in episodes that have not aired', () => {
    const stored = [season(1, [episode(1, { screenshot: '', first_aired: '2027-01-03' })]), season(2)];
    expect(seasonsToRefresh(stored, [1, 2], TODAY)).toEqual([2]);
  });

  it('never asks for more than five, newest first', () => {
    const stored = Array.from({ length: 20 }, (_, i) => season(i + 1, [episode(1, { title: `Episode 1` })]));
    expect(seasonsToRefresh(stored, stored.map(s => s.number), TODAY)).toEqual([20, 19, 18, 17, 16]);
  });
});

describe('mergeSeasons', () => {
  it('fills the gaps of a season saved before it aired', () => {
    const old = season(9, [episode(1, { title: 'Episode 1', overview: '', rating: 0, runtime: 0, screenshot: '' })], { aired_episodes: 0 });
    const fresh = season(9, [episode(1, { title: 'Algo pasa con Morty', screenshot: 'new.jpg' })]);
    const [merged] = mergeSeasons([old], [fresh], TODAY);
    expect(merged.aired_episodes).toBe(1);
    expect(merged.episodes[0]).toMatchObject({ title: 'Algo pasa con Morty', overview: 'Text', rating: 8, runtime: 24, screenshot: 'new.jpg' });
    expect(merged.episodes[0].first_aired).toBe('2026-05-25T03:00:00.000Z');
  });

  it('keeps what was already good, even when the answer comes empty', () => {
    const old = [season(1)];
    const blank = season(1, [episode(1, { title: 'Episodio 1', overview: '', rating: 0, runtime: 0, screenshot: '', first_aired: '' })], { poster: '' });
    expect(mergeSeasons(old, [blank], TODAY)).toEqual(old);
    expect(mergeSeasons(old, [season(1, [episode(1, { title: 'Otro' })])], TODAY)).toEqual(old);
    expect(mergeSeasons(old, [], TODAY)).toEqual(old);
  });

  it('takes a new date for an episode that has not aired', () => {
    const old = [season(1, [episode(1, { first_aired: '2027-01-03' })])];
    const [merged] = mergeSeasons(old, [season(1, [episode(1, { first_aired: '2027-02-10' })])], TODAY);
    expect(merged.episodes[0].first_aired).toBe('2027-02-10');
    expect(merged.aired_episodes).toBe(0);
  });

  it('waits for an announced season to have episodes', () => {
    expect(mergeSeasons([season(1)], [season(2, [])], TODAY)).toEqual([season(1)]);
  });

  it('adds new seasons, and new episodes only to the latest stored one', () => {
    const two = [episode(1), episode(2)];
    const merged = mergeSeasons([season(1), season(2)], [season(3), season(2, two), season(1, two)], TODAY);
    expect(merged.map(s => [s.number, s.episodes.length, s.episode_count])).toEqual([[1, 1, 1], [2, 2, 2], [3, 1, 1]]);
  });
});
