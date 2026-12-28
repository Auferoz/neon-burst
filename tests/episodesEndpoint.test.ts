import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({ env: { TMDB_API_KEY: 'test' } }));
import { GET } from '../src/pages/api/series/episodes';

const show = {
  id: 7, name: 'Algo', original_language: 'ja', genres: [{ name: 'Animación' }, { name: 'Comedia' }],
  episode_run_time: [], poster_path: '/p.jpg', backdrop_path: '/b.jpg',
  seasons: [0, 1, 2].map(n => ({ season_number: n, name: '', episode_count: 2, overview: '' })),
};
const rows = [{ episode_number: 1, name: 'Uno', air_date: '2026-01-01', runtime: 24 }, { episode_number: 2, name: 'Episodio 2', air_date: null }];

function tmdb(answer: (url: URL) => unknown) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input);
    asked.push(url.searchParams.get('append_to_response') ?? '');
    const body = answer(url);
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 });
  });
  return asked;
}
const ask = (query: string) => GET({ url: new URL(`https://x/api/series/episodes?${query}`) } as Parameters<typeof GET>[0]) as Promise<Response>;

describe('GET /api/series/episodes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the episodes from the asked season', async () => {
    const asked = tmdb(url => (url.searchParams.has('append_to_response') ? { ...show, 'season/2': { episodes: rows } } : show));
    const res = await ask('tmdb_id=7&from=2');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      tmdb_id: 7, title: 'Algo', genre: 'Comedia', anime: true, wide: true, image: 'https://image.tmdb.org/t/p/w1280/b.jpg',
      seasons: [{ number: 2, episode_count: 2, minutes: 24, episodes: [
        { number: 1, name: 'Uno', air_date: '2026-01-01' }, { number: 2, name: '', air_date: null },
      ] }],
    });
    expect(asked).toEqual(['', 'season/2']);
  });

  it('never answers half a list', async () => {
    tmdb(url => (url.searchParams.has('append_to_response') ? { ...show, 'season/1': { episodes: rows } } : show));
    expect((await ask('tmdb_id=7')).status).toBe(502);
  });

  it('refuses odd numbers and unknown shows', async () => {
    tmdb(() => null);
    for (const query of ['', 'tmdb_id=0', 'tmdb_id=7a', 'tmdb_id=7&from=-1']) expect((await ask(query)).status, query).toBe(400);
    const missing = await ask('tmdb_id=9');
    expect(missing.status).toBe(404);
    expect((await missing.json() as { error: string }).error).toContain('9');
  });
});
