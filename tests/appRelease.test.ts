import { beforeEach, expect, it, vi } from 'vitest';

const cloudflare = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('cloudflare:workers', () => cloudflare);
import { GET } from '../src/pages/api/app/release/index';
import { GET as DOWNLOAD } from '../src/pages/api/app/release/download';

const SHA = 'ab'.repeat(32);
const API = 'https://api.github.com/repos/Auferoz/neon-burst-app/releases';
const release = (over = {}, asset = {}) => ({
  tag_name: 'v1.18.0', name: '1.18.0', body: 'Novedades', assets: [
    { id: 1, name: 'otra.txt', size: 3, digest: null },
    { id: 9, name: 'NeonBurst.exe', size: 4, digest: `sha256:${SHA}`, ...asset },
  ], ...over,
});

let answers: Record<string, () => Response>;
let asked: { url: string; auth: string | null; redirect?: string }[];

beforeEach(() => {
  cloudflare.env.APP_RELEASE_TOKEN = 'secret-token';
  asked = [];
  answers = { [`${API}/latest`]: () => Response.json(release()), [`${API}/tags/v1.18.0`]: () => Response.json(release()) };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    asked.push({ url, auth: new Headers(init.headers).get('Authorization'), redirect: init.redirect });
    const answer = answers[url];
    if (!answer) return new Response('{}', { status: 404 });
    return answer();
  });
});

const call = (route: typeof GET, query = '') =>
  route({ url: new URL(`https://x/api/app/release${query}`) } as unknown as Parameters<typeof GET>[0]) as Promise<Response>;
const status = async (route: typeof GET, query = '') => (await call(route, query)).status;

it('tells the last version with its size and fingerprint', async () => {
  const res = await call(GET);
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  expect(await res.json()).toEqual({ title: 'NeonBurst 1.18.0', version: '1.18.0', notes: 'Novedades', size: 4, sha256: SHA });
});

it('says what is missing', async () => {
  cloudflare.env.APP_RELEASE_TOKEN = undefined;
  expect(await status(GET)).toBe(503);
  expect(await status(DOWNLOAD, '?version=1.18.0')).toBe(503);
  expect(asked).toEqual([]);
  cloudflare.env.APP_RELEASE_TOKEN = 'secret-token';
  for (const [answer, code] of [
    [() => new Response('{}', { status: 404 }), 404],
    [() => new Response('{}', { status: 401 }), 502],
    [() => new Response('{}', { status: 500 }), 502],
    [() => new Response('<html>'), 502],
    [() => { throw new Error('network'); }, 502],
    [() => Response.json(release({ assets: [] })), 502],
    [() => Response.json(release({ tag_name: 'beta' })), 502],
    [() => Response.json(release({}, { digest: null })), 502],
    [() => Response.json(release({}, { digest: 'md5:1' })), 502],
  ] as [() => Response, number][]) {
    answers[`${API}/latest`] = answer;
    const res = await call(GET);
    expect(res.status).toBe(code);
    expect(JSON.stringify(await res.json())).not.toContain('secret-token');
  }
});

it('hands over the file without giving the token to where it is stored', async () => {
  answers[`${API}/assets/9`] = () => new Response(null, { status: 302, headers: { Location: 'https://storage.example/file?sig=1' } });
  answers['https://storage.example/file?sig=1'] = () => new Response('MZ..');
  const res = await call(DOWNLOAD, '?version=1.18.0');
  expect([res.status, res.headers.get('Content-Length'), res.headers.get('Cache-Control'), await res.text()]).toEqual([200, '4', 'no-store', 'MZ..']);
  expect(asked.map(a => a.auth)).toEqual(['Bearer secret-token', 'Bearer secret-token', null]);
  expect(asked[1]!.redirect).toBe('manual');
});

it('also takes the file when GitHub sends it directly', async () => {
  answers[`${API}/assets/9`] = () => new Response('MZ..');
  expect(await (await call(DOWNLOAD, '?version=1.18.0')).text()).toBe('MZ..');
});

it('refuses odd versions and odd addresses', async () => {
  for (const v of ['', '?version=', '?version=1.18', '?version=../../x', '?version=1.18.0%2F..']) expect(await status(DOWNLOAD, v)).toBe(400);
  expect(asked).toEqual([]);
  expect(await status(DOWNLOAD, '?version=9.9.9')).toBe(404);
  for (const headers of [{}, { Location: 'http://storage.example/file' }, { Location: 'nope' }] as HeadersInit[]) {
    answers[`${API}/assets/9`] = () => new Response(null, { status: 302, headers });
    expect(await status(DOWNLOAD, '?version=1.18.0')).toBe(502);
  }
  answers[`${API}/assets/9`] = () => new Response(null, { status: 302, headers: { Location: 'https://storage.example/gone' } });
  expect(await status(DOWNLOAD, '?version=1.18.0')).toBe(502);
});
