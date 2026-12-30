import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { RewatchFailure, deleteRewatch, updateRewatch } from '../../../../services/seriesRewatches';
import { parseRewatch } from '../../../../utils/rewatch';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** PUT /api/series/rewatches/[id] — corrige el año, el día y la plataforma de una repetición. */
export const PUT: APIRoute = async ({ params, request }) => {
  const parsed = parseRewatch(await request.json().catch(() => null));
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  try {
    const row = await updateRewatch(env.DB, Number(params.id), parsed.value);
    return row ? json(row) : json({ error: 'Repetición no encontrada' }, 404);
  } catch (e) {
    if (e instanceof RewatchFailure) return json({ error: e.message }, e.status);
    throw e;
  }
};

/** DELETE /api/series/rewatches/[id] — borra solo esa repetición; la primera vez queda igual. */
export const DELETE: APIRoute = async ({ params }) => {
  const deleted = await deleteRewatch(env.DB, Number(params.id));
  return deleted ? json({ success: true }) : json({ error: 'Repetición no encontrada' }, 404);
};
