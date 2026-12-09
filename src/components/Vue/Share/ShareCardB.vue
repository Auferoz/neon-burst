<script setup lang="ts">
// Design B · "Póster". Fixed 1080x1920 card, rendered offscreen and captured to
// PNG: inline pixel styles on purpose (not responsive site UI).
import { computed } from 'vue';
import type { ShareCardData } from '../../../utils/shareCard';

const props = defineProps<{ data: ShareCardData }>();

const genres = computed(() => props.data.genres);
const infoLine = computed(() => [props.data.company, props.data.released].filter(Boolean).join(' · '));
const logLabel = computed(() => (props.data.yearLabel ? `GAME LOG · ${props.data.yearLabel}` : 'GAME LOG'));

interface Stat {
  key: string;
  value: string;
  label: string;
  style: string;
}

// The stats strip only shows the blocks the game actually has.
const stats = computed<Stat[]>(() => {
  const d = props.data;
  const list: Stat[] = [];
  if (d.hoursLabel) {
    list.push({
      key: 'hours',
      value: d.hoursLabel,
      label: 'TOTALES',
      style: 'color:#ffffff;text-shadow:0 0 22px rgba(34,211,238,.8)',
    });
  }
  if (d.achievements) {
    list.push({
      key: 'achievements',
      value: `${d.achievements.percent}%`,
      label: `LOGROS ${d.achievements.obtained}/${d.achievements.total}`,
      style: 'color:#ffd84a;text-shadow:0 0 22px rgba(255,216,74,.6)',
    });
  }
  if (d.averageLabel) {
    list.push({
      key: 'average',
      value: d.averageLabel,
      label: 'MEDIA',
      style: 'color:#2bff55;text-shadow:0 0 22px rgba(40,240,74,.7)',
    });
  }
  return list;
});
</script>

<template>
  <div style="position:relative;width:1080px;height:1920px;overflow:hidden;background:#050812;font-family:'JetBrains Mono',ui-monospace,monospace;color:#e8eefc">

    <img v-if="data.coverUrl" :src="data.coverUrl" crossorigin="anonymous" :alt="`Portada de ${data.title}`" style="position:absolute;left:0;top:0;width:1080px;height:1600px;object-fit:cover;filter:saturate(1.25) contrast(1.08) brightness(.95)">
    <div style="position:absolute;left:0;top:0;width:1080px;height:1600px;background:linear-gradient(180deg,rgba(5,8,18,.75) 0%,rgba(5,8,18,0) 22%,rgba(5,8,18,0) 56%,#050812 100%)"></div>
    <div style="position:absolute;left:0;top:0;width:1080px;height:1600px;background:radial-gradient(ellipse at 50% 100%,rgba(47,139,255,.45),transparent 65%);mix-blend-mode:screen"></div>
    <div style="position:absolute;left:0;top:0;width:1080px;height:1920px;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(0,0,0,.55) 100%)"></div>

    <div style="position:absolute;left:80px;right:80px;top:120px;display:flex;justify-content:space-between;align-items:center">
      <div style="font-size:22px;letter-spacing:.28em;font-weight:700;color:#ffffff;text-shadow:0 0 18px rgba(0,0,0,.9)">{{ logLabel }}</div>
      <div style="padding:10px 22px;border:1px solid rgba(255,216,74,.7);background:rgba(30,24,6,.75);border-radius:10px;font-size:20px;letter-spacing:.16em;color:#ffd84a;font-weight:700">{{ data.estado.toUpperCase() }}</div>
    </div>

    <template v-if="data.averageLabel">
      <div style="position:absolute;right:30px;top:1010px;font-size:400px;font-weight:800;line-height:.8;letter-spacing:-.06em;color:transparent;-webkit-text-stroke:3px rgba(61,155,255,.85);text-shadow:0 0 60px rgba(47,139,255,.55)">{{ data.averageLabel }}</div>
      <div style="position:absolute;right:100px;top:975px;font-size:20px;letter-spacing:.3em;color:#9cc9ff;font-weight:700">MEDIA</div>
    </template>

    <div style="position:absolute;left:80px;right:80px;bottom:110px;display:flex;flex-direction:column">

      <div style="display:flex;gap:12px;align-items:center">
        <div v-for="g in genres" :key="g" style="padding:8px 20px;border-radius:10px;background:rgba(110,130,255,.2);border:1px solid rgba(140,160,255,.45);font-size:20px;color:#c3cfff">{{ g }}</div>
        <div v-if="data.platform" style="padding:8px 20px;border-radius:10px;background:rgba(5,10,28,.6);border:1px solid rgba(255,255,255,.2);font-size:20px;color:#d9e4ff">{{ data.platform }}</div>
      </div>

      <h1 style="margin:22px 0 0;font-size:74px;line-height:1.08;font-weight:800;letter-spacing:-.02em;color:#ffffff;text-shadow:0 4px 40px rgba(0,0,0,.9),0 0 50px rgba(47,139,255,.5)">{{ data.title }}</h1>

      <div v-if="infoLine" style="margin-top:16px;font-size:22px;color:#aebfe3">{{ infoLine }}</div>

      <div v-if="stats.length" :style="`margin-top:42px;display:grid;grid-template-columns:repeat(${stats.length},minmax(0,1fr));border:1px solid rgba(120,170,255,.35);border-radius:22px;background:rgba(6,10,24,.82);box-shadow:0 0 50px rgba(47,139,255,.25)`">
        <div
          v-for="(s, i) in stats"
          :key="s.key"
          :style="`padding:32px 8px 26px;text-align:center;${i < stats.length - 1 ? 'border-right:1px solid rgba(120,170,255,.2)' : ''}`"
        >
          <div :style="`font-size:78px;font-weight:800;line-height:1;${s.style}`">{{ s.value }}</div>
          <div style="margin-top:12px;font-size:16px;letter-spacing:.18em;color:#8fa0c0">{{ s.label }}</div>
        </div>
      </div>
    </div>
  </div>
</template>
