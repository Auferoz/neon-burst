/**
 * Pure mapping from a game to the data the share cards render, plus the pure
 * helpers around sharing (file name, text). No DOM, no Vue, no cloudflare:workers
 * import, so Vitest runs it in plain Node.
 */

/** The slice of `GameDetail` the cards need (structural, so no service import). */
export interface ShareCardSource {
  title: string;
  estado: string;
  companie: string;
  released: string;
  console_pc: string;
  genre: string;
  description: string;
  poster: string;
  logros_obt: number;
  logros_total: number;
  dates_played: { year: number; fecha_inicio: string; fecha_final: string; horas: number }[];
  rating_metacritic: number | null;
  rating_opencritic: number | null;
  rating_personal: number | null;
}

export interface ShareCardData {
  title: string;
  estado: string;
  company: string;
  released: string;
  platform: string;
  genres: string[];
  description: string;
  coverUrl: string;
  /** "35h" / "30.5h"; null when there is no recorded time. */
  hoursLabel: string | null;
  achievements: { obtained: number; total: number; percent: number } | null;
  isFullyAchieved: boolean;
  /** First year played. */
  year: number | null;
  /** "2025", or "2022\u20132026" when the game was played across several years. */
  yearLabel: string | null;
  /** True when yearLabel spans more than one year, so a card can size it down to fit. */
  isYearRange: boolean;
  /** Earliest start and latest end, as DD/MM/YYYY (the end is null while ongoing). */
  dateFrom: string | null;
  dateTo: string | null;
  /** "05/11 → 28/11" when both dates fall in one year, otherwise the full range. */
  rangeShort: string | null;
  rangeFull: string | null;
  /** Mean of the ratings that exist; null when there are none. */
  averageScore: number | null;
  /** One decimal, "96.7" / "90.0". */
  averageLabel: string | null;
}

const DESCRIPTION_MAX = 320;

/** Mean of the non-null ratings, rounded to one decimal. Null if none. */
export function averageScore(ratings: (number | null | undefined)[]): number | null {
  const present = ratings.filter((r): r is number => typeof r === 'number' && Number.isFinite(r));
  if (present.length === 0) return null;
  const mean = present.reduce((a, b) => a + b, 0) / present.length;
  return Math.round(mean * 10) / 10;
}

export function normalizeGenres(genre: string | null | undefined): string[] {
  if (!genre) return [];
  return genre
    .replace(/Hack and slash\/Beat 'em up/gi, 'Hack & Slash')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

/** Collapses whitespace and cuts at a word boundary, ending in an ellipsis. */
export function truncateDescription(text: string | null | undefined, max = DESCRIPTION_MAX): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–-]+$/, '');
  return `${base}…`;
}

/** DD/MM/YYYY → sortable number, or null when it does not parse. */
function dateKey(s: string | null | undefined): number | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((s ?? '').trim());
  if (!m) return null;
  return Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]);
}

function extremeDate(values: string[], pick: 'min' | 'max'): string | null {
  let best: { key: number; raw: string } | null = null;
  for (const raw of values) {
    const key = dateKey(raw);
    if (key === null) continue;
    if (!best || (pick === 'min' ? key < best.key : key > best.key)) best = { key, raw: raw.trim() };
  }
  return best ? best.raw : null;
}

function formatHours(total: number): string | null {
  if (!(total > 0)) return null;
  return `${Math.round(total * 10) / 10}h`;
}

/**
 * The cards show DD/MM/YYYY zero-padded, as the reference designs do. Most rows
 * are already stored that way, but IGDB lookups can leave a single-digit day or
 * month behind, which would print '23/4/2025' next to a padded date.
 */
export function padDate(value: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!m) return value;
  return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
}

/**
 * The reference designs only ever showed one year, because their sample game was
 * played in one. Printing just the first year of a game played across several
 * contradicts the date range sitting right under it, so the label spans instead.
 */
export function buildYearLabel(minYear: number | null, maxYear: number | null): string | null {
  if (minYear === null) return null;
  if (maxYear === null || maxYear <= minYear) return String(minYear);
  return `${minYear}\u2013${maxYear}`;
}

export function buildShareCardData(game: ShareCardSource, coverUrl: string): ShareCardData {
  const dates = game.dates_played ?? [];

  const dateFrom = extremeDate(dates.map(d => d.fecha_inicio), 'min');
  const dateTo = extremeDate(dates.map(d => d.fecha_final), 'max');

  const years = dates.map(d => d.year).filter(y => Number.isFinite(y));
  const minYear = years.length ? Math.min(...years) : null;
  const maxYear = years.length ? Math.max(...years) : null;

  let rangeShort: string | null = null;
  let rangeFull: string | null = null;
  if (dateFrom) {
    rangeFull = `${dateFrom} → ${dateTo ?? 'en curso'}`;
    const sameYear = !dateTo || dateFrom.slice(-4) === dateTo.slice(-4);
    rangeShort = sameYear ? `${dateFrom.slice(0, 5)} → ${dateTo ? dateTo.slice(0, 5) : 'en curso'}` : rangeFull;
  }

  const total = game.logros_total || 0;
  const obtained = game.logros_obt || 0;
  const achievements = total > 0 ? { obtained, total, percent: Math.round((obtained / total) * 100) } : null;

  const avg = averageScore([game.rating_metacritic, game.rating_opencritic, game.rating_personal]);

  return {
    title: game.title,
    estado: game.estado,
    company: game.companie || '',
    released: padDate(game.released || ''),
    platform: game.console_pc || '',
    genres: normalizeGenres(game.genre),
    description: truncateDescription(game.description),
    coverUrl,
    hoursLabel: formatHours(dates.reduce((sum, d) => sum + (d.horas || 0), 0)),
    achievements,
    isFullyAchieved: achievements !== null && obtained >= total,
    year: minYear,
    yearLabel: buildYearLabel(minYear, maxYear),
    isYearRange: maxYear !== null && minYear !== null && maxYear > minYear,
    dateFrom,
    dateTo,
    rangeShort,
    rangeFull,
    averageScore: avg,
    averageLabel: avg === null ? null : avg.toFixed(1),
  };
}

/** `neon-burst-<slug>-YYYY-MM-DD.png`, same slug rules as `raffleCaptureFileName`. */
export function shareCardFileName(title: string, date: Date): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'juego';
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `neon-burst-${slug}-${stamp}.png`;
}

/** Caption that travels with the image (share sheet / X / WhatsApp text). */
export function buildShareText(data: ShareCardData): string {
  const parts = [data.title, data.estado];
  if (data.hoursLabel) parts.push(data.hoursLabel);
  if (data.averageLabel) parts.push(`Media ${data.averageLabel}`);
  parts.push('Neon Burst');
  return parts.filter(Boolean).join(' · ');
}

export type ShareTarget = 'x' | 'instagram' | 'whatsapp';

/**
 * Text-only web intent for a network (the image can never travel through a URL).
 * Instagram has none, so it returns null.
 */
export function buildIntentUrl(target: ShareTarget, text: string): string | null {
  const q = encodeURIComponent(text);
  if (target === 'x') return `https://twitter.com/intent/tweet?text=${q}`;
  if (target === 'whatsapp') return `https://wa.me/?text=${q}`;
  return null;
}
