<script setup lang="ts">
import { ref, computed, nextTick, onBeforeUnmount, onMounted, type Component } from 'vue';
import '../../../styles/share-fonts.css';
import ShareCardA from './ShareCardA.vue';
import ShareCardB from './ShareCardB.vue';
import ShareCardC from './ShareCardC.vue';
import { igdbImage } from '../../../utils/igdbImage';
import {
  buildShareCardData,
  buildShareText,
  shareCardFileName,
  type ShareCardData,
  type ShareCardSource,
  type ShareTarget,
} from '../../../utils/shareCard';
import { captureNodeToPng, downloadBlob, preloadCover, shareImage } from '../../../utils/shareImage';

const props = defineProps<{ game: ShareCardSource }>();

interface Design {
  id: 'A' | 'B' | 'C';
  label: string;
  hint: string;
  component: Component;
}

const DESIGNS: Design[] = [
  { id: 'A', label: 'Neón centrado', hint: 'Portada con marco neón y datos flotando', component: ShareCardA },
  { id: 'B', label: 'Póster', hint: 'Portada a pantalla completa y media gigante', component: ShareCardB },
  { id: 'C', label: 'Panel HUD', hint: 'Ficha completa con logros, historial y detalles', component: ShareCardC },
];

const open = ref(false);
const design = ref<Design | null>(null);
const building = ref(false);
const error = ref('');
const notice = ref('');
const acting = ref(false);
const blob = ref<Blob | null>(null);
const previewUrl = ref('');
const cardData = ref<ShareCardData | null>(null);
// The card is mounted offscreen at full size only while it is being captured.
const staging = ref(false);
const stage = ref<HTMLElement | null>(null);
const dialog = ref<HTMLElement | null>(null);
const closeBtn = ref<HTMLButtonElement | null>(null);

let runId = 0;
let opener: HTMLElement | null = null;

/**
 * Astro server-renders this island, and Vue SSR writes <Teleport> content into a
 * buffer Astro never emits into <body>. Hydration then looks for teleport anchors
 * that do not exist and the insert fails on a null parent. Rendering both
 * teleports only after mount keeps them a client-only concern.
 */
const mounted = ref(false);
onMounted(() => {
  mounted.value = true;
});

const stageComponent = computed(() => design.value?.component ?? null);
const fileName = computed(() => shareCardFileName(props.game.title, new Date()));
const ready = computed(() => !!blob.value && !building.value);

function resetPreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = '';
  blob.value = null;
}

async function generate(d: Design) {
  const id = ++runId;
  design.value = d;
  building.value = true;
  error.value = '';
  notice.value = '';
  resetPreview();

  try {
    const coverUrl = await preloadCover(igdbImage(props.game.poster, 'cover_big_2x'));
    if (id !== runId) return;
    cardData.value = buildShareCardData(props.game, coverUrl);
    staging.value = true;
    await nextTick();
    const node = stage.value?.firstElementChild as HTMLElement | null;
    if (!node) throw new Error('No se pudo preparar la imagen');
    const png = await captureNodeToPng(node);
    if (id !== runId) return;
    blob.value = png;
    previewUrl.value = URL.createObjectURL(png);
  } catch (e) {
    if (id === runId) error.value = (e as Error).message || 'No se pudo generar la imagen';
  } finally {
    if (id === runId) {
      building.value = false;
      staging.value = false;
    }
  }
}

function onKeydown(e: KeyboardEvent) {
  if (!open.value) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    close();
    return;
  }
  if (e.key !== 'Tab' || !dialog.value) return;
  // Focus trap between the enabled controls of the dialog
  const focusables = [...dialog.value.querySelectorAll<HTMLElement>('button:not([disabled])')];
  if (focusables.length === 0) return;
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  const active = document.activeElement as HTMLElement | null;
  if (e.shiftKey && (active === first || !dialog.value.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !dialog.value.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * The dialog is teleported to <body>, so the page behind it keeps its place in
 * the tab order and the accessibility tree even while it is visually covered —
 * a screen reader can still walk the page under the overlay. `inert` removes a
 * subtree from focus, assistive tech and pointer events at once. The dialog is
 * outside <main>, so it stays reachable.
 */
function setBackgroundInert(on: boolean) {
  for (const el of document.querySelectorAll<HTMLElement>('body > main, body > nav')) {
    if (on) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }
}

async function openFor(d: Design, e: MouseEvent) {
  opener = e.currentTarget as HTMLElement;
  open.value = true;
  document.body.style.overflow = 'hidden';
  setBackgroundInert(true);
  document.addEventListener('keydown', onKeydown);
  nextTick(() => closeBtn.value?.focus());
  await generate(d);
}

function close() {
  if (!open.value) return;
  runId++; // drop any capture still in flight
  open.value = false;
  building.value = false;
  staging.value = false;
  resetPreview();
  document.body.style.overflow = '';
  document.removeEventListener('keydown', onKeydown);
  // Before focusing the opener: it lives inside <main>, which is still inert.
  setBackgroundInert(false);
  opener?.focus();
  opener = null;
}

function onBackdrop(e: MouseEvent) {
  if (e.target === e.currentTarget) close();
}

const SHARE_MESSAGES: Record<ShareTarget, string> = {
  x: 'Descargamos la imagen y abrimos X en otra pestaña. Adjúntala al post desde tus descargas.',
  whatsapp: 'Descargamos la imagen y abrimos WhatsApp en otra pestaña. Adjúntala al mensaje desde tus descargas.',
  instagram: 'Descargamos la imagen. Instagram no permite publicar desde la web: súbela desde la app de Instagram.',
};

async function share(target: ShareTarget) {
  if (!blob.value || !cardData.value || acting.value) return;
  acting.value = true;
  error.value = '';
  notice.value = '';
  try {
    const outcome = await shareImage(
      blob.value,
      fileName.value,
      target,
      buildShareText(cardData.value),
      `Neon Burst · ${props.game.title}`,
    );
    if (outcome === 'shared') notice.value = 'Listo, imagen compartida.';
    else if (outcome === 'downloaded') notice.value = SHARE_MESSAGES[target];
  } catch (e) {
    error.value = (e as Error).message || 'No se pudo compartir la imagen';
  } finally {
    acting.value = false;
  }
}

function download() {
  if (!blob.value) return;
  downloadBlob(blob.value, fileName.value);
  error.value = '';
  notice.value = 'Imagen descargada.';
}

onBeforeUnmount(() => {
  runId++;
  resetPreview();
  document.removeEventListener('keydown', onKeydown);
  if (open.value) {
    document.body.style.overflow = '';
    setBackgroundInert(false);
  }
});

const actionClass =
  'inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-neon-blue border border-neon-blue/30 rounded-lg hover:bg-neon-blue/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-blue transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
</script>

<template>
  <div class="border border-border-default rounded-xl p-5">
    <h2 class="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3">Compartir</h2>
    <div class="h-px bg-linear-to-r from-neon-blue/30 via-neon-cyan/15 to-transparent mb-4"></div>

    <ul class="space-y-2" aria-label="Diseños para compartir">
      <li v-for="d in DESIGNS" :key="d.id">
        <button
          type="button"
          class="w-full text-left px-3 py-2.5 rounded-lg border border-border-default hover:border-neon-blue/40 hover:bg-neon-blue/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-blue transition-colors cursor-pointer"
          :aria-label="`Generar imagen para compartir con el diseño ${d.id}: ${d.label}`"
          @click="openFor(d, $event)"
        >
          <span class="flex items-center gap-2 text-sm font-medium text-text-primary">
            <span class="inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-bold text-neon-cyan border border-neon-cyan/30 bg-neon-cyan/10">{{ d.id }}</span>
            {{ d.label }}
          </span>
          <span class="block text-[11px] text-text-muted mt-1 pl-8">{{ d.hint }}</span>
        </button>
      </li>
    </ul>

    <!-- Offscreen full-size card, only while capturing -->
    <Teleport v-if="mounted" to="body">
      <div
        v-if="staging && stageComponent && cardData"
        ref="stage"
        aria-hidden="true"
        style="position:fixed;left:-99999px;top:0;width:1080px;height:1920px;pointer-events:none"
      >
        <component :is="stageComponent" :data="cardData" />
      </div>
    </Teleport>

    <Teleport v-if="mounted" to="body">
      <div
        v-if="open"
        class="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 backdrop-blur-sm overflow-y-auto p-4 sm:p-8"
        @mousedown="onBackdrop"
      >
        <div
          ref="dialog"
          class="relative w-full max-w-md bg-surface-1 border border-border-default rounded-2xl shadow-2xl my-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
        >
          <div class="flex items-center justify-between p-5 border-b border-border-default">
            <h2 id="share-modal-title" class="text-lg font-bold text-text-primary">
              Compartir · {{ design?.label }}
            </h2>
            <button
              ref="closeBtn"
              type="button"
              class="w-8 h-8 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-neon-blue transition-colors cursor-pointer"
              aria-label="Cerrar"
              @click="close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div class="p-5 space-y-4">
            <!-- Scaled preview of the generated PNG -->
            <div class="mx-auto w-full max-w-[16rem] aspect-9/16 rounded-xl overflow-hidden border border-border-default bg-surface-2 flex items-center justify-center">
              <img
                v-if="previewUrl"
                :src="previewUrl"
                :alt="`Vista previa de la imagen de ${game.title} con el diseño ${design?.label}`"
                class="w-full h-full object-contain"
              />
              <p v-else-if="building" class="text-xs text-text-muted px-4 text-center" role="status">
                <span class="inline-block w-4 h-4 mr-2 align-[-3px] rounded-full border-2 border-neon-blue/30 border-t-neon-blue motion-safe:animate-spin" aria-hidden="true"></span>
                Generando imagen...
              </p>
              <p v-else class="text-xs text-text-muted px-4 text-center">Sin vista previa</p>
            </div>

            <div v-if="error" class="text-xs text-neon-pink bg-neon-pink/10 border border-neon-pink/20 rounded-lg px-3 py-2" role="alert">
              {{ error }}
              <button
                v-if="design && !building"
                type="button"
                class="ml-2 underline cursor-pointer"
                @click="generate(design)"
              >
                Reintentar
              </button>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <button type="button" :class="actionClass" :disabled="!ready || acting" aria-label="Compartir en X (Twitter)" @click="share('x')">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l16 16" /><path d="M20 4 4 20" /></svg>
                X (Twitter)
              </button>
              <button type="button" :class="actionClass" :disabled="!ready || acting" aria-label="Compartir en Instagram" @click="share('instagram')">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="20" x="2" y="2" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" x2="17.51" y1="6.5" y2="6.5" /></svg>
                Instagram
              </button>
              <button type="button" :class="actionClass" :disabled="!ready || acting" aria-label="Compartir en WhatsApp" @click="share('whatsapp')">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /></svg>
                WhatsApp
              </button>
              <button type="button" :class="actionClass" :disabled="!ready || acting" aria-label="Descargar imagen" @click="download">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" /></svg>
                Descargar imagen
              </button>
            </div>

            <p class="text-[11px] text-text-muted min-h-4" role="status" aria-live="polite">{{ notice }}</p>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
