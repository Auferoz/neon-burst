<script setup lang="ts">
// Design A · "Neón centrado". Fixed 1080x1920 card, rendered offscreen and
// captured to PNG: inline pixel styles on purpose (not responsive site UI).
import { computed } from 'vue';
import type { ShareCardData } from '../../../utils/shareCard';

const props = defineProps<{ data: ShareCardData }>();

const RING_LENGTH = 590.6;
const ringOffset = computed(() => RING_LENGTH * (1 - (props.data.achievements?.percent ?? 0) / 100));
const metaParts = computed(() => [props.data.company, props.data.released, props.data.platform].filter(Boolean));
const genres = computed(() => props.data.genres);
const logLabel = computed(() => (props.data.yearLabel ? `GAME LOG · ${props.data.yearLabel}` : 'GAME LOG'));
const footerLabel = computed(() =>
  [props.data.platform.toUpperCase(), props.data.yearLabel ? `MI BIBLIOTECA ${props.data.yearLabel}` : 'MI BIBLIOTECA']
    .filter(Boolean)
    .join(' · '),
);
</script>

<template>
  <div style="position:relative;width:1080px;height:1920px;overflow:hidden;box-sizing:border-box;background:#050812;font-family:'JetBrains Mono',ui-monospace,monospace;color:#e8eefc">

    <img v-if="data.coverUrl" :src="data.coverUrl" crossorigin="anonymous" alt="" style="position:absolute;left:-220px;top:-120px;width:1520px;height:2033px;object-fit:cover;filter:blur(48px) saturate(1.5) brightness(.5);opacity:.95">
    <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,8,18,.5) 0%,rgba(5,8,18,.15) 30%,rgba(5,8,18,.8) 58%,#050812 80%)"></div>
    <div style="position:absolute;inset:0;background-image:radial-gradient(rgba(120,170,255,.22) 1.6px,transparent 1.8px);background-size:38px 38px;opacity:.55"></div>
    <div style="position:absolute;left:40px;top:340px;width:1000px;height:1000px;background:radial-gradient(circle,rgba(47,139,255,.5) 0%,rgba(34,211,238,.12) 40%,transparent 68%)"></div>

    <div style="position:relative;z-index:2;box-sizing:border-box;padding:120px 80px 0;display:flex;flex-direction:column">

      <div style="display:flex;justify-content:space-between;align-items:center">
        <div style="display:flex;align-items:center;gap:14px;font-size:22px;letter-spacing:.28em;color:#9cc9ff;font-weight:700">
          <div style="width:14px;height:14px;background:#2f8bff;box-shadow:0 0 18px #2f8bff"></div>
          <span>{{ logLabel }}</span>
        </div>
        <div style="padding:10px 22px;border:1px solid rgba(255,216,74,.65);background:rgba(255,216,74,.14);border-radius:10px;font-size:20px;letter-spacing:.16em;color:#ffd84a;font-weight:700">{{ data.estado.toUpperCase() }}</div>
      </div>

      <div style="position:relative;height:960px;margin-top:44px">

        <div style="position:absolute;left:140px;top:0;width:640px;height:856px;border-radius:26px;padding:4px;box-sizing:border-box;background:linear-gradient(135deg,#2f8bff,#22d3ee 45%,#28f04a 75%,#2f8bff);box-shadow:0 0 90px rgba(47,139,255,.65),0 50px 100px rgba(0,0,0,.75)">
          <img v-if="data.coverUrl" :src="data.coverUrl" crossorigin="anonymous" :alt="`Portada de ${data.title}`" style="display:block;width:100%;height:100%;object-fit:cover;border-radius:22px">
          <div v-else style="width:100%;height:100%;border-radius:22px;background:#0b1226"></div>
        </div>
        <div style="position:absolute;left:110px;top:-30px;width:46px;height:46px;border-top:4px solid #5db0ff;border-left:4px solid #5db0ff"></div>
        <div style="position:absolute;left:764px;top:-30px;width:46px;height:46px;border-top:4px solid #5db0ff;border-right:4px solid #5db0ff"></div>
        <div style="position:absolute;left:110px;top:840px;width:46px;height:46px;border-bottom:4px solid #5db0ff;border-left:4px solid #5db0ff"></div>

        <div v-if="data.hoursLabel" style="position:absolute;right:0;top:110px;padding:20px 28px;border-radius:18px;background:rgba(6,10,24,.9);border:1px solid rgba(34,211,238,.6);box-shadow:0 0 40px rgba(34,211,238,.3)">
          <div style="font-size:16px;letter-spacing:.2em;color:#8fa0c0">TIEMPO TOTAL</div>
          <div style="margin-top:6px;font-size:68px;font-weight:800;line-height:1;color:#ffffff;text-shadow:0 0 26px rgba(34,211,238,.9)">{{ data.hoursLabel }}</div>
        </div>

        <div v-if="data.yearLabel" style="position:absolute;left:0;top:560px;padding:20px 28px;border-radius:18px;background:rgba(6,10,24,.9);border:1px solid rgba(47,139,255,.6);box-shadow:0 0 40px rgba(47,139,255,.35)">
          <div style="font-size:16px;letter-spacing:.2em;color:#8fa0c0">JUGADO EN</div>
          <!-- A year range is more than twice as wide as one year, so it steps down to keep the box from eating the cover. A single year keeps the reference design's 68px. -->
          <div :style="`margin-top:6px;font-size:${data.isYearRange ? 48 : 68}px;font-weight:800;line-height:1;color:#ffffff;text-shadow:0 0 26px rgba(47,139,255,.9)`">{{ data.yearLabel }}</div>
          <div v-if="data.rangeShort" style="margin-top:8px;font-size:17px;color:#9cc9ff">{{ data.rangeShort }}</div>
        </div>

        <div v-if="data.achievements" style="position:absolute;right:-10px;top:735px;width:230px;height:230px">
          <svg width="230" height="230" viewBox="0 0 230 230" aria-hidden="true" style="position:absolute;inset:0;filter:drop-shadow(0 0 22px rgba(47,139,255,.8))">
            <defs><linearGradient id="share-a-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f8bff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>
            <circle cx="115" cy="115" r="108" fill="#060a18"/>
            <circle cx="115" cy="115" r="94" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="14"/>
            <circle cx="115" cy="115" r="94" fill="none" stroke="url(#share-a-ring)" stroke-width="14" stroke-linecap="round" :stroke-dasharray="RING_LENGTH" :stroke-dashoffset="ringOffset" transform="rotate(-90 115 115)"/>
          </svg>
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
            <div style="font-size:60px;font-weight:800;line-height:1;color:#2f9bff;text-shadow:0 0 24px rgba(47,139,255,.9)">{{ data.achievements.percent }}%</div>
            <div style="margin-top:8px;font-size:16px;letter-spacing:.2em;color:#8fa0c0">LOGROS</div>
            <div style="margin-top:2px;font-size:20px;font-weight:700;color:#ffd84a">{{ data.achievements.obtained }} / {{ data.achievements.total }}</div>
          </div>
        </div>
      </div>

      <h1 style="margin:30px 0 0;font-size:72px;line-height:1.1;font-weight:800;letter-spacing:-.01em;color:#ffffff;text-shadow:0 0 40px rgba(47,139,255,.55)">{{ data.title }}</h1>

      <div v-if="metaParts.length" style="margin-top:18px;display:flex;flex-wrap:wrap;gap:8px 22px;font-size:22px;color:#9fb2d6">
        <template v-for="(part, i) in metaParts" :key="i">
          <span v-if="i > 0" style="color:#3f6fb5">·</span>
          <span>{{ part }}</span>
        </template>
      </div>

      <div v-if="genres.length" style="margin-top:20px;display:flex;gap:12px">
        <div v-for="g in genres" :key="g" style="padding:8px 20px;border-radius:10px;background:rgba(110,130,255,.16);border:1px solid rgba(140,160,255,.35);font-size:20px;color:#b9c6ff">{{ g }}</div>
      </div>

      <div v-if="data.averageLabel" style="margin-top:48px;padding:36px 20px 30px;border-radius:24px;text-align:center;background:rgba(40,240,74,.07);border:1px solid rgba(40,240,74,.5);box-shadow:0 0 50px rgba(40,240,74,.2)">
        <div style="font-size:140px;font-weight:800;line-height:1;color:#2bff55;text-shadow:0 0 36px rgba(40,240,74,.85)">{{ data.averageLabel }}</div>
        <div style="margin-top:14px;font-size:20px;letter-spacing:.3em;color:#9fb2d6">MEDIA DE PUNTAJES</div>
      </div>

      <div style="margin-top:50px;display:flex;align-items:center;gap:18px;font-size:18px;letter-spacing:.24em;color:#6f86b0">
        <div style="flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(47,139,255,.7))"></div>
        <span>{{ footerLabel }}</span>
        <div style="flex:1;height:1px;background:linear-gradient(270deg,transparent,rgba(47,139,255,.7))"></div>
      </div>

    </div>
  </div>
</template>
