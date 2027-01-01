/**
 * New versions of the Windows app: releases of a private GitHub repo, handed
 * over with a token that only this server knows (APP_RELEASE_TOKEN, read-only).
 */
const RELEASES = 'https://api.github.com/repos/Auferoz/neon-burst-app/releases';
const FILE = 'NeonBurst.exe';

export interface AppRelease {
  title: string;
  version: string;
  notes: string;
  size: number;
  sha256: string;
}

/** Why there is no release to give, with the status to answer. */
export class ReleaseError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export const isVersion = (v: string | null): v is string => /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v ?? '');

async function ask(url: string, token: string, accept: string): Promise<Response> {
  try {
    return await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'User-Agent': 'neonburst.cl', 'X-GitHub-Api-Version': '2022-11-28' },
      // Followed by hand: the token is for GitHub and nobody else.
      redirect: 'manual',
    });
  } catch {
    throw new ReleaseError(502, 'GitHub no respondió');
  }
}

async function read(path: string, token: string): Promise<AppRelease & { asset: number }> {
  const res = await ask(`${RELEASES}/${path}`, token, 'application/vnd.github+json');
  // GitHub also says 404 when the token may not see the repo.
  if (res.status === 404) throw new ReleaseError(404, 'No hay ninguna versión publicada, o APP_RELEASE_TOKEN no puede ver el repositorio');
  if (res.status === 401) throw new ReleaseError(502, 'GitHub no aceptó APP_RELEASE_TOKEN: puede haber vencido');
  if (!res.ok) throw new ReleaseError(502, `GitHub tuvo un problema (error ${res.status})`);

  const release = await res.json().catch(() => null) as {
    tag_name?: string; body?: string | null; assets?: { id: number; name: string; size: number; digest?: string | null }[];
  } | null;
  const version = release?.tag_name?.replace(/^v/, '') ?? null;
  const asset = release?.assets?.find(a => a.name === FILE);
  if (!isVersion(version) || !asset) throw new ReleaseError(502, `La última versión publicada no tiene ${FILE}`);
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset.digest ?? '')?.[1];
  if (!sha256) throw new ReleaseError(502, 'GitHub no dio la huella del archivo, y sin ella no se puede comprobar');
  return { title: `NeonBurst ${version}`, version, notes: release?.body ?? '', size: asset.size, sha256, asset: asset.id };
}

export async function latestRelease(token: string): Promise<AppRelease> {
  const { asset: _, ...release } = await read('latest', token);
  return release;
}

/** The program of exactly that version, as it arrives. */
export async function openRelease(version: string, token: string): Promise<{ size: number; body: ReadableStream }> {
  const { asset, size } = await read(`tags/v${version}`, token);
  let res = await ask(`${RELEASES}/assets/${asset}`, token, 'application/octet-stream');
  if (res.status >= 300 && res.status < 400) {
    const to = res.headers.get('Location') ?? '';
    if (!to.startsWith('https://')) throw new ReleaseError(502, 'GitHub no dijo de dónde bajar el archivo');
    res = await fetch(to).catch(() => { throw new ReleaseError(502, 'GitHub no respondió'); });
  }
  if (!res.ok || !res.body) throw new ReleaseError(502, `GitHub no entregó el archivo (error ${res.status})`);
  return { size, body: res.body };
}
