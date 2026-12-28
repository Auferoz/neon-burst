import { describe, it, expect } from 'vitest';
import {
  blankDeadImages, fillHeadshots, fillImages, fillSeasonImages, imageSources, isDeadImage, posterSources, traktImage, traktPoster,
} from '../src/utils/mediaImages';

const DEAD = 'https://media.trakt.tv/images/movies/000/254/935/posters/medium/747ce926e6.jpg.webp';
const LIVE = 'https://image.tmdb.org/t/p/w500/abc.jpg';

describe('isDeadImage', () => {
  it('flags every Trakt image host', () => {
    expect(isDeadImage(DEAD)).toBe(true);
    expect(isDeadImage('https://walter.trakt.tv/images/x.jpg')).toBe(true);
  });

  it('keeps TMDB, empty and lookalike hosts', () => {
    expect(isDeadImage(LIVE)).toBe(false);
    expect(isDeadImage('')).toBe(false);
    expect(isDeadImage(null)).toBe(false);
    expect(isDeadImage('https://nottrakt.tv/x.jpg')).toBe(false);
    expect(isDeadImage('https://example.com/media.trakt.tv/x.jpg')).toBe(false);
  });
});

describe('posterSources', () => {
  it('tries the Trakt poster first and TMDB as the fallback', () => {
    expect(posterSources(DEAD, LIVE)).toEqual([DEAD, LIVE]);
  });

  it('goes straight to TMDB when there is no Trakt poster', () => {
    expect(posterSources(null, LIVE)).toEqual([LIVE]);
    expect(posterSources('', LIVE)).toEqual([LIVE]);
  });

  it('does not repeat a Trakt URL still stored in the TMDB column', () => {
    expect(posterSources(DEAD, DEAD)).toEqual([DEAD]);
    expect(posterSources(null, null)).toEqual([]);
  });
});

describe('traktPoster', () => {
  it('adds the missing protocol and keeps the host', () => {
    expect(traktPoster('media.trakt.tv/images/x.jpg.webp')).toBe('https://media.trakt.tv/images/x.jpg.webp');
    expect(traktPoster(DEAD)).toBe(DEAD);
    expect(traktPoster(undefined)).toBe('');
  });
});

describe('traktImage', () => {
  it('never returns a dead URL, with or without protocol', () => {
    expect(traktImage(DEAD)).toBe('');
    expect(traktImage('media.trakt.tv/images/x.jpg.webp')).toBe('');
    expect(traktImage(undefined)).toBe('');
  });

  it('would accept a new working host', () => {
    expect(traktImage('images.example.com/x.jpg')).toBe('https://images.example.com/x.jpg');
  });
});

describe('imageSources', () => {
  it('drops empty, dead and repeated URLs and keeps the order', () => {
    expect(imageSources(DEAD, '', LIVE, null, LIVE, 'https://a.b/c.jpg')).toEqual([LIVE, 'https://a.b/c.jpg']);
  });
});

describe('blankDeadImages', () => {
  it('blanks only dead URLs and leaves valid JSON', () => {
    const json = JSON.stringify([
      { name: 'Ann "A" Lee', headshot: DEAD },
      { name: 'Bo', headshot: LIVE, note: 'see trakt.tv/x' },
    ]);
    expect(JSON.parse(blankDeadImages(json))).toEqual([
      { name: 'Ann "A" Lee', headshot: '' },
      { name: 'Bo', headshot: LIVE, note: 'see trakt.tv/x' },
    ]);
  });
});

describe('fill helpers', () => {
  it('fillImages only completes empty lists', () => {
    expect(fillImages({ poster: ['own'], logo: [] as string[] }, { poster: ['x'], logo: ['y'] }))
      .toEqual({ poster: ['own'], logo: ['y'] });
    expect(fillImages({ poster: [] as string[] }, null)).toEqual({ poster: [] });
  });

  it('fillHeadshots matches by TMDB id and never by position', () => {
    const cast = [{ headshot: '', tmdb_id: 2 }, { headshot: 'own', tmdb_id: 1 }, { headshot: '', tmdb_id: null }];
    const tmdb = [{ headshot: 'one', tmdb_id: 1 }, { headshot: 'two', tmdb_id: 2 }];
    expect(fillHeadshots(cast, tmdb).map(p => p.headshot)).toEqual(['two', 'own', '']);
  });

  it('fillSeasonImages matches by season and episode number', () => {
    const own = [{ number: 2, poster: '', episodes: [{ number: 5, screenshot: '' }, { number: 6, screenshot: 'own' }] }];
    const tmdb = [
      { number: 1, poster: 'p1', episodes: [{ number: 5, screenshot: 'wrong' }] },
      { number: 2, poster: 'p2', episodes: [{ number: 5, screenshot: 's5' }, { number: 6, screenshot: 's6' }] },
    ];
    expect(fillSeasonImages(own, tmdb)).toEqual([
      { number: 2, poster: 'p2', episodes: [{ number: 5, screenshot: 's5' }, { number: 6, screenshot: 'own' }] },
    ]);
  });
});
