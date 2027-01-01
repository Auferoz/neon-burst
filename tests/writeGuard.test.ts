import { describe, it, expect } from 'vitest';
import { appKeyCovers, isValidAppKey, isWrite } from '../src/utils/writeGuard';

const KEY = 'nb_' + 'a'.repeat(43);

describe('isWrite', () => {
  it('lets every read through', () => {
    for (const method of ['GET', 'HEAD', 'OPTIONS']) expect(isWrite(method, '/api/games')).toBe(false);
  });

  it('catches writes on any path, however it is spelled', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) expect(isWrite(method, '/api/games/7')).toBe(true);
    expect(isWrite('DELETE', '/%61pi/games/7')).toBe(true);
    expect(isWrite('DELETE', '/api//games/7')).toBe(true);
    expect(isWrite('POST', '/API/movies')).toBe(true);
  });

  it('leaves the PIN endpoints reachable', () => {
    expect(isWrite('POST', '/api/streaming/unlock')).toBe(false);
    expect(isWrite('POST', '/api/streaming/lock')).toBe(false);
    expect(isWrite('POST', '/api/streaming/unlock/other')).toBe(true);
  });
});

describe('appKeyCovers', () => {
  it('covers games, movies and series, with their scores, episodes and repeats', () => {
    for (const path of ['/api/games', '/api/games/7', '/api/movies', '/api/movies/7', '/api/movies/score/7', '/api/movies/days', '/api/movies/wanted',
      '/api/series', '/api/series/7', '/api/series/score/lupin', '/api/series/score/see-2019', '/api/series/episodes', '/api/series/rewatches/1',
      '/api/app/state', '/api/app/release', '/api/app/release/download']) expect(appKeyCovers(path)).toBe(true);
    for (const path of ['/api/movies/score', '/api/series/score', '/api/series/score/a/b', '/api/series/score/%2e%2e', '/api/movies/sync', '/api/series/sync', '/api/series/rewatches', '/api/movies/wanted/1', '/api/movies/episodes', '/api/movies/days/1', '/api/series/episodes/1', '/api/moviesx', '/api/seriesx',
      '/api/gamesx', '/api/games/7/x', '/api/games/x', '/api/todo/tasks', '/api/manga/1', '/api/app', '/api/app/statex', '/api/app/state/1', '/api/app/release/x']) {
      expect(appKeyCovers(path)).toBe(false);
    }
  });
});

describe('isValidAppKey', () => {
  it('accepts only the exact key', () => {
    expect(isValidAppKey(`Bearer ${KEY}`, KEY)).toBe(true);
    for (const header of [null, '', KEY, 'Bearer ', `Bearer ${KEY}x`, `Bearer ${KEY.slice(0, -1)}b`, `Basic ${KEY}`]) {
      expect(isValidAppKey(header, KEY)).toBe(false);
    }
  });

  it('stays closed when the server key is missing or too short', () => {
    expect(isValidAppKey('Bearer ', undefined)).toBe(false);
    expect(isValidAppKey('Bearer ', '')).toBe(false);
    expect(isValidAppKey('Bearer 1234', '1234')).toBe(false);
  });
});
