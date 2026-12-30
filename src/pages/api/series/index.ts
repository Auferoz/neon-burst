import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getAllSeries, createSeriesEntry } from '../../../services/seriesService';
import { syncShowByTmdbId, syncSingleShow, type TraktRequestError } from '../../../services/seriesSync';
import { RewatchFailure, addRewatch } from '../../../services/seriesRewatches';
import { parseSeriesQuery } from '../../../utils/mediaQuery';
import { parseRewatch } from '../../../utils/rewatch';
import { parseWatchedYear } from '../../../utils/watchedYear';

export const prerender = false;

export const GET: APIRoute = async () => {
  const series = await getAllSeries(env.DB);
  return new Response(JSON.stringify(series), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
    },
  });
};

/** Con `rewatch: true` la temporada ya estaba vista y se registra otra vez, en otro año. */
export const POST: APIRoute = async ({ request }) => {
  const data = await request.json();

  const yearWatched = parseWatchedYear(data.year_watched);
  if (!data.trakt_slug || !data.season_number || yearWatched === null) {
    return new Response(JSON.stringify({ error: 'trakt_slug, season_number y year_watched (0 = sin año) son obligatorios' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const rewatch = data.rewatch === true ? parseRewatch(data) : null;
  if (rewatch && !rewatch.ok) {
    return new Response(JSON.stringify({ error: rewatch.error }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // `trakt_slug` trae lo que se escribió en el formulario: un slug, una URL o un id de TMDB
  const query = String(data.trakt_slug).trim();
  let slug = query;

  // Primero como slug tal cual: si ya está en el caché no hay nada que resolver
  const cached = await env.DB.prepare('SELECT trakt_slug FROM series_cache WHERE trakt_slug = ?')
    .bind(query).first();

  if (!cached) {
    const parsed = parseSeriesQuery(query);
    if (!parsed) {
      return new Response(JSON.stringify({ error: 'Escribe la URL o el id de la serie en TMDB, o el slug o la URL de Trakt' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    try {
      const resolved = parsed.kind === 'tmdb'
        ? await syncShowByTmdbId(env.DB, parsed.id)
        : await syncSingleShow(env.DB, parsed.slug) ? parsed.slug : null;
      if (resolved) {
        slug = resolved;
      } else {
        const error = parsed.kind === 'tmdb'
          ? `TMDB no tiene ninguna serie con el id ${parsed.id}`
          : `No se encontró la serie "${parsed.slug}" (ni en Trakt ni en TMDB). Prueba pegando la URL completa de TMDB.`;
        return new Response(JSON.stringify({ error }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    } catch (e) {
      const err = e as TraktRequestError;
      return new Response(JSON.stringify({ error: err.message }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  try {
    const entry = rewatch
      ? await addRewatch(env.DB, slug, Number(data.season_number), rewatch.value)
      : await createSeriesEntry(env.DB, { ...data, trakt_slug: slug, year_watched: yearWatched });
    return new Response(JSON.stringify(entry), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = (e as Error).message;
    if (e instanceof RewatchFailure) {
      return new Response(JSON.stringify({ error: msg }), {
        status: e.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (msg.includes('UNIQUE')) {
      return new Response(JSON.stringify({ error: 'Ya tienes registrada esa temporada. Si la viste otra vez, marca "La volví a ver"' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
