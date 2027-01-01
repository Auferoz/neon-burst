import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { latestRelease } from '../../../../services/appRelease';
import { answer } from '../../../../utils/appReleaseAnswer';

export const prerender = false;

/** GET /api/app/release — the last version of the Windows app. Private: see src/middleware.ts. */
export const GET: APIRoute = () => answer(env, async token => Response.json(await latestRelease(token)));
