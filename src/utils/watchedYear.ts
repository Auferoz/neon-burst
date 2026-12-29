/** The year something was watched; 0 means it was watched, but nobody knows when. */
export const NO_YEAR = 0;

export function isWatchedYear(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
    && (value === NO_YEAR || (value >= 1900 && value <= 9999));
}

/** Also takes a year written as text. A missing year gives null, never NO_YEAR. */
export function parseWatchedYear(value: unknown): number | null {
  const year = typeof value === 'string' && value.trim() ? Number(value) : value;
  return isWatchedYear(year) ? year : null;
}

export function watchedYearLabel(year: number | ''): string {
  return year === NO_YEAR ? 'Sin año' : String(year);
}
