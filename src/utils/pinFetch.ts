/**
 * `fetch` for requests that change data. When the server answers that the PIN
 * session is missing, it opens the PIN dialog (PinDialog.vue, mounted in
 * Layout.astro) and repeats the request once.
 */
import { shallowRef } from 'vue';
import { PIN_REQUIRED } from './writeGuard';

type Send = (url: string, init?: RequestInit) => Promise<Response>;

export function createPinFetch(ask: () => Promise<boolean>, send: Send): Send {
  return async (url, init) => {
    const res = await send(url, init);
    if (res.status !== 403) return res;
    const body = await res.clone().json().catch(() => null) as { code?: string } | null;
    if (body?.code !== PIN_REQUIRED || !(await ask())) return res;
    return send(url, init);
  };
}

/** Set while someone waits for the PIN. PinDialog.vue shows itself and calls it. */
export const pendingPin = shallowRef<((unlocked: boolean) => void) | null>(null);
let waiting: Promise<boolean> | null = null;

/** Simultaneous requests share one dialog. */
function askPin(): Promise<boolean> {
  waiting ??= new Promise<boolean>((resolve) => {
    pendingPin.value = (unlocked) => {
      pendingPin.value = null;
      waiting = null;
      resolve(unlocked);
    };
  });
  return waiting;
}

export const pinFetch = createPinFetch(askPin, (url, init) => fetch(url, init));
