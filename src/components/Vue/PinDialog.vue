<script setup lang="ts">
/**
 * Asks for the PIN when a change is refused for lack of a session (see
 * src/utils/pinFetch.ts). A native modal <dialog>: it sits above every other
 * modal and keeps the focus inside without extra code.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { pendingPin } from '../../utils/pinFetch';

const dialog = ref<HTMLDialogElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const pin = ref('');
const error = ref('');
const checking = ref(false);

function show() {
  if (!pendingPin.value || !dialog.value || dialog.value.open) return;
  pin.value = '';
  error.value = '';
  dialog.value.showModal();
  nextTick(() => input.value?.focus());
}

function finish(unlocked: boolean) {
  const answer = pendingPin.value;
  dialog.value?.close();
  answer?.(unlocked);
}

function lockedMessage(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Demasiados intentos. Vuelve a probar en ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
}

async function unlock() {
  if (checking.value) return;
  if (!/^\d{6}$/.test(pin.value)) {
    error.value = 'El PIN tiene 6 dígitos';
    return;
  }
  checking.value = true;
  error.value = '';
  try {
    const res = await fetch('/api/streaming/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: pin.value }),
    });
    if (res.ok) {
      finish(true);
      return;
    }
    const data = await res.json().catch(() => ({})) as { error?: string; retryAfter?: number; remaining?: number };
    error.value = res.status === 429
      ? lockedMessage(data.retryAfter ?? 900)
      : `${data.error ?? 'No se pudo comprobar el PIN'}${data.remaining ? `. Quedan ${data.remaining} intentos` : ''}`;
  } catch {
    error.value = 'No se pudo conectar con el servidor';
  } finally {
    checking.value = false;
  }
  pin.value = '';
  nextTick(() => input.value?.focus());
}

watch(pendingPin, show);
onMounted(show);
onBeforeUnmount(() => finish(false));
</script>

<template>
  <!-- keydown.stop: Escape closes this dialog, not the form underneath -->
  <dialog
    ref="dialog"
    aria-labelledby="pin-dialog-title"
    class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border-hover bg-surface-1 p-6 text-text-primary shadow-2xl backdrop:bg-black/70"
    @cancel.prevent="finish(false)"
    @keydown.stop
  >
    <form class="space-y-4" novalidate @submit.prevent="unlock">
      <div class="space-y-1">
        <h2 id="pin-dialog-title" class="text-lg font-bold">Introduce el PIN</h2>
        <p class="text-xs text-text-secondary">Hace falta para guardar cambios. Dura 8 horas en este navegador.</p>
      </div>
      <div>
        <label for="pin-dialog-input" class="mb-1 block text-xs text-text-muted">PIN de 6 dígitos</label>
        <input
          id="pin-dialog-input"
          ref="input"
          v-model="pin"
          type="password"
          inputmode="numeric"
          maxlength="6"
          autocomplete="off"
          :aria-invalid="!!error"
          aria-describedby="pin-dialog-error"
          class="w-full rounded-lg border border-border-input bg-surface-2 px-3 py-2 text-center text-lg tracking-[0.5em] focus:border-neon-purple focus:outline-none focus:ring-1 focus:ring-neon-purple/50"
        />
        <p id="pin-dialog-error" role="alert" class="mt-2 min-h-4 text-xs text-neon-pink">{{ error }}</p>
      </div>
      <div class="flex justify-end gap-3">
        <button type="button" class="cursor-pointer rounded-lg border border-border-default px-4 py-2 text-xs text-text-muted transition-colors hover:border-border-hover hover:text-text-primary" @click="finish(false)">
          Cancelar
        </button>
        <button type="submit" :disabled="checking" class="cursor-pointer rounded-lg bg-neon-purple px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-neon-purple/80 disabled:cursor-not-allowed disabled:opacity-50">
          {{ checking ? 'Comprobando...' : 'Desbloquear' }}
        </button>
      </div>
    </form>
  </dialog>
</template>
