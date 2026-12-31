/** Dónde ver un título en Chile, según TMDB (`watch/providers`, con datos de JustWatch). */

const COUNTRY = 'CL';

type Providers = Array<{ provider_name: string }>;

export interface TmdbWatchProviders {
  results?: Record<string, { flatrate?: Providers; free?: Providers; ads?: Providers; rent?: Providers; buy?: Providers } | undefined>;
}

export interface WatchOptions {
  /** Con suscripción, gratis o con anuncios. */
  stream: string[];
  /** Solo pagando por ese título. */
  rent: string[];
}

/** "Netflix Standard with Ads" es el mismo servicio que "Netflix". */
const service = (name: string) => name.replace(/( Standard| Basic)? with Ads$/i, '').trim();

/** Listas vacías: no está en Chile. `null`: TMDB no lo dijo. */
export function toWatchOptions(data: TmdbWatchProviders | undefined): WatchOptions | null {
  if (!data?.results) return null;
  const here = data.results[COUNTRY] ?? {};
  const names = (...lists: Array<Providers | undefined>) =>
    [...new Set(lists.flatMap(list => list ?? []).map(p => service(p.provider_name)))];
  const stream = names(here.flatrate, here.free, here.ads);
  return { stream, rent: names(here.rent, here.buy).filter(name => !stream.includes(name)) };
}
