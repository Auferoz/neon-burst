import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { MAX_STATE_BYTES, getAppRevision, getAppState, putAppState } from '../../../services/appState';

export const prerender = false;

const reply = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const json = (body: unknown, status = 200) => reply(JSON.stringify(body), status);

/**
 * GET /api/app/state — `{ revision, data }`, or `{ revision }` alone when
 * `?since=` is still the last one. Private: see src/middleware.ts.
 */
export const GET: APIRoute = async ({ url }) => {
  const since = url.searchParams.get('since');
  if (since && since === String(await getAppRevision(env.DB))) return json({ revision: Number(since) });
  const state = await getAppState(env.DB);
  // `data` is already JSON.
  return state ? reply(`{"revision":${state.revision},"data":${state.data}}`) : json({ revision: 0, data: null });
};

/** PUT /api/app/state — `{ revision, data }`, with the revision `data` was made from. 409 if there is a newer one. */
export const PUT: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => null) as { revision?: unknown; data?: unknown } | null;
  const { revision, data } = body ?? {};
  if (!Number.isSafeInteger(revision) || (revision as number) < 0) return json({ error: 'revision debe ser un número entero' }, 400);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return json({ error: 'data debe ser un objeto' }, 400);

  const text = JSON.stringify(data);
  if (new TextEncoder().encode(text).length > MAX_STATE_BYTES) return json({ error: 'El progreso es demasiado grande para guardarlo' }, 413);

  const saved = await putAppState(env.DB, revision as number, text);
  if (saved !== null) return json({ revision: saved });
  return json({ error: 'Otra PC guardó cambios antes', revision: await getAppRevision(env.DB) }, 409);
};
