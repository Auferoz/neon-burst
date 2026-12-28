import { describe, expect, it } from 'vitest';
import { parseSeriesQuery, seriesSlugCandidates, titleToSlug } from '../src/utils/mediaQuery';

describe('parseSeriesQuery', () => {
  it('lee el id de una URL de TMDB, con o sin el resto de la ruta', () => {
    const expected = { kind: 'tmdb', id: 67637 };
    expect(parseSeriesQuery('https://www.themoviedb.org/tv/67637-hasta-que-te-conoc')).toEqual(expected);
    expect(parseSeriesQuery(' https://www.themoviedb.org/tv/67637/season/1?language=es ')).toEqual(expected);
  });

  it('acepta el id de TMDB pelado', () => {
    expect(parseSeriesQuery('67637')).toEqual({ kind: 'tmdb', id: 67637 });
  });

  it('sigue aceptando slug y URL de Trakt', () => {
    expect(parseSeriesQuery('white-collar')).toEqual({ kind: 'slug', slug: 'white-collar' });
    expect(parseSeriesQuery('https://app.trakt.tv/shows/white-collar')).toEqual({ kind: 'slug', slug: 'white-collar' });
  });

  it('rechaza URLs de películas: su id es de otra serie en /tv', () => {
    expect(parseSeriesQuery('https://www.themoviedb.org/movie/693134-dune-part-two')).toBeNull();
    expect(parseSeriesQuery('https://app.trakt.tv/movies/dune-part-two-2024')).toBeNull();
  });

  it('rechaza lo vacío y lo que no tiene forma de slug', () => {
    expect(parseSeriesQuery('  ')).toBeNull();
    expect(parseSeriesQuery('hasta que te conocí')).toBeNull();
  });
});

describe('titleToSlug', () => {
  it('saca tildes, apóstrofes y símbolos', () => {
    expect(titleToSlug('Hasta que te conocí')).toBe('hasta-que-te-conoci');
    expect(titleToSlug("Grey's Anatomy")).toBe('grey-s-anatomy');
    expect(titleToSlug('¿Quién mató a Sara?')).toBe('quien-mato-a-sara');
  });

  it('queda vacío si el título no tiene caracteres latinos', () => {
    expect(titleToSlug('進撃の巨人')).toBe('');
  });
});

describe('seriesSlugCandidates', () => {
  it('va del slug simple al que no puede chocar', () => {
    expect(seriesSlugCandidates('The Office', 2005, 2316)).toEqual([
      'the-office', 'the-office-2005', 'the-office-tmdb-2316',
    ]);
  });

  it('nunca propone un slug solo numérico: se confundiría con un id', () => {
    expect(seriesSlugCandidates('1923', 2022, 157744)).toEqual(['1923-2022', '1923-tmdb-157744']);
  });

  it('cae al id si el título no da slug, y omite el año si falta', () => {
    expect(seriesSlugCandidates('進撃の巨人', 2013, 1429)).toEqual(['tmdb-1429']);
    expect(seriesSlugCandidates('Dark', null, 70523)).toEqual(['dark', 'dark-tmdb-70523']);
  });
});
