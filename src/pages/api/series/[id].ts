import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { updateSeriesEntry, deleteSeriesEntry } from '../../../services/seriesService';
import { firstTimeProblem } from '../../../services/seriesRewatches';
import { isWatchedYear } from '../../../utils/watchedYear';

export const prerender = false;

export const PUT: APIRoute = async ({ params, request }) => {
  const id = Number(params.id);
  const data = await request.json();
  if ('year_watched' in data && !isWatchedYear(data.year_watched)) {
    return new Response(JSON.stringify({ error: 'year_watched debe ser un año de 4 dígitos, o 0 si no se sabe' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const clash = 'year_watched' in data ? await firstTimeProblem(env.DB, id, data.year_watched) : null;
  if (clash) {
    return new Response(JSON.stringify({ error: clash }), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const entry = await updateSeriesEntry(env.DB, id, data);

  if (!entry) {
    return new Response(JSON.stringify({ error: 'Entry not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify(entry), {
    headers: { 'Content-Type': 'application/json' },
  });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = Number(params.id);
  const problem = await firstTimeProblem(env.DB, id);
  if (problem) {
    return new Response(JSON.stringify({ error: problem }), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const deleted = await deleteSeriesEntry(env.DB, id);

  if (!deleted) {
    return new Response(JSON.stringify({ error: 'Entry not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
