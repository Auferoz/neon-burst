import { describe, it, expect } from 'vitest';
import {
  averageScore,
  buildIntentUrl,
  buildShareCardData,
  buildShareText,
  normalizeGenres,
  padDate,
  buildYearLabel,
  shareCardFileName,
  truncateDescription,
  type ShareCardSource,
} from '../src/utils/shareCard';

function game(over: Partial<ShareCardSource> = {}): ShareCardSource {
  return {
    title: 'The Legend of Zelda: Ocarina of Time',
    estado: 'Completado',
    companie: 'Nintendo EPD',
    released: '05/11/2026',
    console_pc: 'Switch 2',
    genre: 'Puzzle, Adventure',
    description: 'Link must become the hero of time.',
    poster: 'co26z5',
    logros_obt: 45,
    logros_total: 45,
    dates_played: [{ year: 2026, fecha_inicio: '05/11/2026', fecha_final: '28/11/2026', horas: 35 }],
    rating_metacritic: 99,
    rating_opencritic: 97,
    rating_personal: 94,
    ...over,
  };
}

describe('averageScore', () => {
  it('averages all three ratings to one decimal', () => {
    expect(averageScore([99, 97, 94])).toBe(96.7);
  });

  it('rounds to one decimal, not to an integer', () => {
    expect(averageScore([90, 91, 91])).toBe(90.7);
    expect(averageScore([80, 80, 81])).toBe(80.3);
  });

  it('ignores null and undefined entries', () => {
    expect(averageScore([85, null, undefined])).toBe(85);
    expect(averageScore([80, null, 90])).toBe(85);
  });

  it('keeps fractional OpenCritic values in the mean', () => {
    expect(averageScore([90, 83.4, null])).toBe(86.7);
  });

  it('returns null when nothing is rated (never NaN)', () => {
    expect(averageScore([null, null, null])).toBeNull();
    expect(averageScore([])).toBeNull();
  });
});

describe('normalizeGenres', () => {
  it('splits on commas, trims and drops empties', () => {
    expect(normalizeGenres(' Puzzle ,Adventure,, ')).toEqual(['Puzzle', 'Adventure']);
  });

  it("rewrites the 'Hack and slash/Beat 'em up' IGDB genre", () => {
    expect(normalizeGenres("Hack and slash/Beat 'em up, Adventure")).toEqual(['Hack & Slash', 'Adventure']);
  });

  it('handles empty input', () => {
    expect(normalizeGenres('')).toEqual([]);
    expect(normalizeGenres(null)).toEqual([]);
  });
});

describe('truncateDescription', () => {
  it('leaves short text alone', () => {
    expect(truncateDescription('Short.', 50)).toBe('Short.');
  });

  it('cuts at a word boundary and adds an ellipsis', () => {
    const out = truncateDescription('one two three four five six', 15);
    expect(out).toBe('one two three…');
    expect(out.length).toBeLessThanOrEqual(15);
  });

  it('collapses whitespace and newlines', () => {
    expect(truncateDescription('a\n\n  b', 50)).toBe('a b');
  });
});

describe('buildShareCardData', () => {
  it('maps every field of a fully filled game', () => {
    const d = buildShareCardData(game(), 'https://img/x.webp');
    expect(d.title).toBe('The Legend of Zelda: Ocarina of Time');
    expect(d.estado).toBe('Completado');
    expect(d.company).toBe('Nintendo EPD');
    expect(d.released).toBe('05/11/2026');
    expect(d.platform).toBe('Switch 2');
    expect(d.genres).toEqual(['Puzzle', 'Adventure']);
    expect(d.coverUrl).toBe('https://img/x.webp');
    expect(d.hoursLabel).toBe('35h');
    expect(d.achievements).toEqual({ obtained: 45, total: 45, percent: 100 });
    expect(d.isFullyAchieved).toBe(true);
    expect(d.year).toBe(2026);
    expect(d.yearLabel).toBe('2026');
    expect(d.dateFrom).toBe('05/11/2026');
    expect(d.dateTo).toBe('28/11/2026');
    expect(d.rangeShort).toBe('05/11 → 28/11');
    expect(d.rangeFull).toBe('05/11/2026 → 28/11/2026');
    expect(d.averageScore).toBe(96.7);
    expect(d.averageLabel).toBe('96.7');
  });

  it('shows one decimal even when the mean is an integer', () => {
    const d = buildShareCardData(game({ rating_metacritic: 90, rating_opencritic: 90, rating_personal: 90 }), '');
    expect(d.averageLabel).toBe('90.0');
  });

  it('averages only the ratings that exist (one present)', () => {
    const d = buildShareCardData(game({ rating_metacritic: null, rating_opencritic: null, rating_personal: 88 }), '');
    expect(d.averageScore).toBe(88);
    expect(d.averageLabel).toBe('88.0');
  });

  it('omits the score when no rating exists', () => {
    const d = buildShareCardData(
      game({ rating_metacritic: null, rating_opencritic: null, rating_personal: null }),
      '',
    );
    expect(d.averageScore).toBeNull();
    expect(d.averageLabel).toBeNull();
  });

  it('copes with empty dates_played', () => {
    const d = buildShareCardData(game({ dates_played: [] }), '');
    expect(d.hoursLabel).toBeNull();
    expect(d.year).toBeNull();
    expect(d.yearLabel).toBeNull();
    expect(d.dateFrom).toBeNull();
    expect(d.dateTo).toBeNull();
    expect(d.rangeShort).toBeNull();
    expect(d.rangeFull).toBeNull();
  });

  it('sums hours across sessions and spans years', () => {
    const d = buildShareCardData(
      game({
        dates_played: [
          { year: 2026, fecha_inicio: '03/01/2026', fecha_final: '20/01/2026', horas: 10.5 },
          { year: 2025, fecha_inicio: '15/12/2025', fecha_final: '31/12/2025', horas: 20 },
        ],
      }),
      '',
    );
    expect(d.hoursLabel).toBe('30.5h');
    expect(d.dateFrom).toBe('15/12/2025');
    expect(d.dateTo).toBe('20/01/2026');
    expect(d.yearLabel).toBe('2025–2026');
    expect(d.isYearRange).toBe(true);
    // Crossing a year boundary keeps the full dates: '15/12 → 20/01' would hide that.
    expect(d.rangeShort).toBe('15/12/2025 → 20/01/2026');
  });

  it('keeps going when the last session has no end date', () => {
    const d = buildShareCardData(
      game({ dates_played: [{ year: 2026, fecha_inicio: '01/02/2026', fecha_final: '', horas: 4 }] }),
      '',
    );
    expect(d.dateFrom).toBe('01/02/2026');
    expect(d.dateTo).toBeNull();
    expect(d.rangeFull).toBe('01/02/2026 → en curso');
  });

  it('reports achievements as null when the game has none', () => {
    const d = buildShareCardData(game({ logros_obt: 0, logros_total: 0 }), '');
    expect(d.achievements).toBeNull();
    expect(d.isFullyAchieved).toBe(false);
  });

  it('computes a partial achievement percentage', () => {
    const d = buildShareCardData(game({ logros_obt: 10, logros_total: 30 }), '');
    expect(d.achievements).toEqual({ obtained: 10, total: 30, percent: 33 });
    expect(d.isFullyAchieved).toBe(false);
  });

  it('truncates a very long description', () => {
    const d = buildShareCardData(game({ description: 'word '.repeat(200) }), '');
    expect(d.description.length).toBeLessThanOrEqual(320);
    expect(d.description.endsWith('…')).toBe(true);
  });
});

describe('shareCardFileName', () => {
  it('builds neon-burst-<slug>-YYYY-MM-DD.png', () => {
    expect(shareCardFileName('The Legend of Zelda: Ocarina of Time', new Date(2026, 11, 9))).toBe(
      'neon-burst-the-legend-of-zelda-ocarina-of-time-2026-12-09.png',
    );
  });

  it('strips accents and falls back to "juego" on an empty slug', () => {
    expect(shareCardFileName('Pokémon', new Date(2026, 0, 5))).toBe('neon-burst-pokemon-2026-01-05.png');
    expect(shareCardFileName('???', new Date(2026, 0, 5))).toBe('neon-burst-juego-2026-01-05.png');
  });
});

describe('buildShareText', () => {
  it('includes title, state, hours and the average when present', () => {
    const d = buildShareCardData(game(), '');
    expect(buildShareText(d)).toBe('The Legend of Zelda: Ocarina of Time · Completado · 35h · Media 96.7 · Neon Burst');
  });

  it('skips the parts that are missing', () => {
    const d = buildShareCardData(
      game({ dates_played: [], rating_metacritic: null, rating_opencritic: null, rating_personal: null }),
      '',
    );
    expect(buildShareText(d)).toBe('The Legend of Zelda: Ocarina of Time · Completado · Neon Burst');
  });
});

describe('buildIntentUrl', () => {
  it('encodes the text for X and WhatsApp', () => {
    expect(buildIntentUrl('x', 'Zelda & más')).toBe('https://twitter.com/intent/tweet?text=Zelda%20%26%20m%C3%A1s');
    expect(buildIntentUrl('whatsapp', 'Zelda & más')).toBe('https://wa.me/?text=Zelda%20%26%20m%C3%A1s');
  });

  it('has no web intent for Instagram', () => {
    expect(buildIntentUrl('instagram', 'x')).toBeNull();
  });
});

describe('padDate', () => {
  it('zero-pads a single-digit day or month', () => {
    expect(padDate('23/4/2025')).toBe('23/04/2025');
    expect(padDate('5/4/2025')).toBe('05/04/2025');
  });

  it('leaves an already padded date untouched', () => {
    expect(padDate('05/11/2026')).toBe('05/11/2026');
  });

  it('returns anything it does not recognise unchanged', () => {
    expect(padDate('')).toBe('');
    expect(padDate('2025')).toBe('2025');
    expect(padDate('TBA')).toBe('TBA');
  });
});

describe('buildYearLabel', () => {
  it('shows a single year on its own', () => {
    expect(buildYearLabel(2025, 2025)).toBe('2025');
  });

  it('joins first and last year with an en dash when they differ', () => {
    expect(buildYearLabel(2022, 2023)).toBe('2022\u20132023');
    expect(buildYearLabel(2022, 2026)).toBe('2022\u20132026');
  });

  it('returns null when there is no year', () => {
    expect(buildYearLabel(null, null)).toBeNull();
  });
});

describe('buildShareCardData year range', () => {
  const played = (...years: number[]) =>
    years.map(y => ({ year: y, fecha_inicio: `01/01/${y}`, fecha_final: `30/04/${y}`, horas: 10 }));

  it('spans every year played, not just the first', () => {
    const d = buildShareCardData(game({ dates_played: played(2022, 2023, 2024, 2025, 2026) }), '');
    expect(d.yearLabel).toBe('2022\u20132026');
    expect(d.isYearRange).toBe(true);
  });

  it('stays a single year, and not a range, for one year', () => {
    const d = buildShareCardData(game({ dates_played: played(2025) }), '');
    expect(d.yearLabel).toBe('2025');
    expect(d.isYearRange).toBe(false);
  });

  it('is not a range when several entries share one year', () => {
    const d = buildShareCardData(game({ dates_played: played(2025, 2025) }), '');
    expect(d.yearLabel).toBe('2025');
    expect(d.isYearRange).toBe(false);
  });

  it('has no label and is not a range without play dates', () => {
    const d = buildShareCardData(game({ dates_played: [] }), '');
    expect(d.yearLabel).toBeNull();
    expect(d.isYearRange).toBe(false);
  });
});
