import { ReleaseError } from '../services/appRelease';

/** Runs `work` with the token for GitHub, and turns what goes wrong into an answer the app can show. */
export async function answer(env: unknown, work: (token: string) => Promise<Response>): Promise<Response> {
  const { APP_RELEASE_TOKEN: token } = env as Record<string, string | undefined>;
  let res: Response;
  try {
    if (!token) throw new ReleaseError(503, 'Falta APP_RELEASE_TOKEN en Cloudflare');
    res = await work(token);
  } catch (error) {
    if (!(error instanceof ReleaseError)) throw error;
    res = Response.json({ error: error.message }, { status: error.status });
  }
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
