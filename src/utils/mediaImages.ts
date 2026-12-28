/**
 * Imágenes de películas y series: qué URLs sirven y cómo completar las que faltan.
 *
 * Trakt dejó de servir `media.trakt.tv`: el 2026-12-28 las 1114 URLs distintas
 * del catálogo respondían 404. Por eso una URL de ese host se trata como "sin
 * imagen" en todos lados: no se guarda, no se pide y no pisa una de TMDB.
 *
 * Excepción a propósito: el póster principal. Su URL de Trakt se guarda aparte
 * (`poster_trakt`, `season_posters_trakt_json`) y se prueba antes que la de TMDB.
 */

const DEAD_IMAGE_HOST = /(^|\.)trakt\.(tv|us)$/i;
const DEAD_URL_IN_JSON = /"https?:\/\/(?:[a-z0-9-]+\.)*trakt\.(?:tv|us)\/[^"]*"/gi;

/** `true` si la URL apunta a un host de imágenes que ya no responde. */
export function isDeadImage(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return DEAD_IMAGE_HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** La URL si sirve, o '' si está vacía o apunta a un host muerto. */
export function liveImage(url: string | null | undefined): string {
  return !url || isDeadImage(url) ? '' : url;
}

/** URL de un póster de la API de Trakt (a veces sin protocolo), sin descartar su host. */
export function traktPoster(url?: string | null): string {
  if (!url) return '';
  return url.startsWith('http') ? url : `https://${url}`;
}

/** Imagen de la API de Trakt, o '' si su host está muerto. */
export function traktImage(url?: string | null): string {
  return liveImage(traktPoster(url));
}

/** Póster principal: primero el de Trakt y, si falla, el de TMDB. */
export function posterSources(trakt: string | null | undefined, tmdb: string | null | undefined): string[] {
  return [...new Set([trakt || '', liveImage(tmdb)].filter(Boolean))];
}

/** Fuentes en orden de preferencia, sin vacías, muertas ni repetidas. */
export function imageSources(...urls: Array<string | null | undefined>): string[] {
  return [...new Set(urls.map(liveImage).filter(Boolean))];
}

/** Vacía las URLs muertas dentro de una columna JSON, sin tocar el resto. */
export function blankDeadImages(json: string): string {
  return json.replace(DEAD_URL_IN_JSON, '""');
}

/** Completa las listas de imágenes vacías con las de TMDB. */
export function fillImages<T extends object>(images: T, fallback?: T | null): T {
  if (!fallback) return images;
  const filled = { ...images };
  for (const key of Object.keys(fallback) as Array<keyof T>) {
    if (!(filled[key] as unknown[] | undefined)?.length) filled[key] = fallback[key];
  }
  return filled;
}

/** Completa las fotos del reparto que faltan, emparejando por id de TMDB. */
export function fillHeadshots<T extends { headshot: string; tmdb_id: number | null }>(cast: T[], fallback: T[] = []): T[] {
  const byId = new Map(fallback.map(p => [p.tmdb_id, p.headshot]));
  return cast.map(p => p.headshot || !p.tmdb_id ? p : { ...p, headshot: byId.get(p.tmdb_id) || '' });
}

interface SeasonWithImages {
  number: number;
  poster: string;
  episodes: Array<{ number: number; screenshot: string }>;
}

/** Completa pósters de temporada y capturas de episodios, emparejando por número. */
export function fillSeasonImages<T extends SeasonWithImages>(seasons: T[], fallback: T[] = []): T[] {
  return seasons.map(season => {
    const other = fallback.find(s => s.number === season.number);
    if (!other) return season;
    const shots = new Map(other.episodes.map(e => [e.number, e.screenshot]));
    return {
      ...season,
      poster: season.poster || other.poster,
      episodes: season.episodes.map(e => ({ ...e, screenshot: e.screenshot || shots.get(e.number) || '' })),
    };
  });
}
