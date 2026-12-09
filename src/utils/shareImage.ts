/**
 * Browser-only: DOM node → PNG, and handing that PNG to the user.
 *
 * No social network accepts an image through a URL intent. The only way the
 * actual file travels is `navigator.share({ files })`; everywhere else we
 * download it and, for X / WhatsApp, open their text intent so the user can
 * attach the file by hand. Pure helpers (file name, text, intent URLs) live in
 * `shareCard.ts` so they stay testable.
 */
import { domToBlob } from 'modern-screenshot';
import { buildIntentUrl, type ShareTarget } from './shareCard';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

const FONT = "'JetBrains Mono'";

async function ensureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`400 20px ${FONT}`),
      document.fonts.load(`500 20px ${FONT}`),
      document.fonts.load(`700 20px ${FONT}`),
      document.fonts.load(`800 20px ${FONT}`),
    ]);
    await document.fonts.ready;
  } catch {
    // Fallback monospace is fine.
  }
}

/**
 * Preloads the cover with CORS enabled. Resolves with the URL when it loaded
 * and `''` when it did not, so the card renders without it instead of failing.
 */
export function preloadCover(url: string): Promise<string> {
  if (!url) return Promise.resolve('');
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(url);
    img.onerror = () => resolve('');
    img.src = url;
  });
}

async function waitForImages(node: HTMLElement): Promise<void> {
  const imgs = Array.from(node.querySelectorAll('img'));
  await Promise.all(
    imgs.map(img =>
      img.complete && img.naturalWidth > 0
        ? Promise.resolve()
        : new Promise<void>(resolve => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          }),
    ),
  );
}

/** Renders a mounted, full-size (1080×1920) node to a PNG blob. */
export async function captureNodeToPng(node: HTMLElement): Promise<Blob> {
  await ensureFonts();
  await waitForImages(node);
  const blob = await domToBlob(node, {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    scale: 1,
    type: 'image/png',
    backgroundColor: '#050812',
  });
  if (!blob) throw new Error('No se pudo generar la imagen');
  return blob;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Share the image to one network. Call it straight from the click handler (the
 * blob must already exist) so the browser still honours the user gesture for
 * `navigator.share` and `window.open`.
 */
export async function shareImage(
  blob: Blob,
  fileName: string,
  target: ShareTarget,
  text: string,
  title: string,
): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: 'image/png' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // Any other share failure falls back to a download.
    }
  }

  downloadBlob(blob, fileName);
  const intent = buildIntentUrl(target, text);
  if (intent) window.open(intent, '_blank', 'noopener,noreferrer');
  return 'downloaded';
}
