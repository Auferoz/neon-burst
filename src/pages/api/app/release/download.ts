import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { ReleaseError, isVersion, openRelease } from '../../../../services/appRelease';
import { answer } from '../../../../utils/appReleaseAnswer';

export const prerender = false;

/**
 * GET /api/app/release/download?version=1.18.0 — the program of that version,
 * and not "the last one": the app compares it with the fingerprint it was given.
 */
export const GET: APIRoute = ({ url }) => answer(env, async token => {
  const version = url.searchParams.get('version');
  if (!isVersion(version)) throw new ReleaseError(400, 'version debe ser como 1.18.0');
  const { size, body } = await openRelease(version, token);
  return new Response(body, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) } });
});
