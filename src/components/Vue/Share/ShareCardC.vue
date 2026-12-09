<script setup lang="ts">
// Design C · "Panel HUD". Fixed 1080x1920 card, rendered offscreen and captured
// to PNG: inline pixel styles on purpose (not responsive site UI).
import { computed } from 'vue';
import type { ShareCardData } from '../../../utils/shareCard';

const props = defineProps<{ data: ShareCardData }>();

const genres = computed(() => props.data.genres);
const headerLabel = computed(() =>
  [props.data.estado.toUpperCase(), props.data.platform.toUpperCase()].filter(Boolean).join(' · '),
);

const showProgress = computed(() => !!props.data.achievements);
const showHistory = computed(() => !!(props.data.hoursLabel || props.data.yearLabel));
const gridColumns = computed(() => (showProgress.value ? 1 : 0) + (showHistory.value ? 1 : 0));

const details = computed(() => {
  const d = props.data;
  const rows: { label: string; value: string; right?: boolean }[] = [];
  if (d.platform) rows.push({ label: 'Plataforma', value: d.platform });
  if (d.company) rows.push({ label: 'Compañía', value: d.company, right: true });
  if (d.released) rows.push({ label: 'Lanzamiento', value: d.released });
  if (d.year) rows.push({ label: 'Primer año jugado', value: String(d.year) });
  return rows;
});
</script>

<template>
  <div style="position:relative;width:1080px;height:1920px;overflow:hidden;background:#050812;font-family:'JetBrains Mono',ui-monospace,monospace;color:#e8eefc">

    <img v-if="data.coverUrl" :src="data.coverUrl" crossorigin="anonymous" alt="" style="position:absolute;left:-200px;top:-260px;width:1480px;height:1980px;object-fit:cover;filter:blur(60px) saturate(1.4) brightness(.4);opacity:.9">
    <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,8,18,.2) 0%,rgba(5,8,18,.85) 40%,#050812 65%)"></div>
    <!-- Floor grid, kept byte-for-byte as the source design has it. The plane is hinged at its top edge, which in practice renders it all but invisible over this background. That is how the reference artifact looks, and matching the artifact is the requirement, so do not "fix" the geometry here. -->
    <div style="position:absolute;left:-300px;top:1250px;width:1680px;height:900px;perspective:700px;overflow:hidden">
      <div style="position:absolute;left:0;top:0;width:1680px;height:1400px;transform-origin:50% 0%;transform:rotateX(62deg);background-image:linear-gradient(rgba(47,139,255,.7) 2px,transparent 2px),linear-gradient(90deg,rgba(47,139,255,.7) 2px,transparent 2px);background-size:110px 110px;opacity:.6"></div>
    </div>
    <div style="position:absolute;left:0;top:1230px;width:1080px;height:260px;background:linear-gradient(180deg,#050812 0%,rgba(5,8,18,0) 100%)"></div>

    <div style="position:relative;z-index:2;box-sizing:border-box;padding:110px 70px 0;display:flex;flex-direction:column;gap:34px">

      <div v-if="data.isFullyAchieved" style="display:flex;align-items:center;gap:34px;padding:32px 38px;border-radius:22px;border:1px solid rgba(255,216,74,.55);background:linear-gradient(90deg,rgba(255,216,74,.18),rgba(255,216,74,.03));box-shadow:0 0 60px rgba(255,216,74,.22)">
        <svg width="104" height="104" viewBox="0 0 24 24" fill="none" stroke="#ffd84a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Trofeo" style="filter:drop-shadow(0 0 14px rgba(255,216,74,.8));flex:none"><path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div style="font-size:19px;letter-spacing:.3em;color:#ffd84a;font-weight:700">LOGRO DESBLOQUEADO</div>
          <div style="font-size:64px;font-weight:800;line-height:1;color:#ffffff;text-shadow:0 0 30px rgba(255,216,74,.6)">100% COMPLETADO</div>
        </div>
      </div>

      <div style="border:1px solid rgba(120,170,255,.3);border-radius:22px;background:rgba(7,11,26,.78);overflow:hidden;box-shadow:0 0 60px rgba(47,139,255,.2)">
        <div style="display:flex;align-items:center;gap:10px;padding:16px 24px;border-bottom:1px solid rgba(120,170,255,.2);background:rgba(47,139,255,.08)">
          <div style="width:14px;height:14px;border-radius:50%;background:#2f8bff"></div>
          <div style="width:14px;height:14px;border-radius:50%;background:#22d3ee"></div>
          <div style="width:14px;height:14px;border-radius:50%;background:#2bff55"></div>
          <div style="margin-left:14px;font-size:18px;letter-spacing:.2em;color:#ffd84a;font-weight:700">{{ headerLabel }}</div>
        </div>
        <div style="display:flex;gap:30px;padding:30px">
          <div style="flex:none;width:460px;height:615px;border-radius:16px;padding:3px;box-sizing:border-box;background:linear-gradient(135deg,#2f8bff,#22d3ee 50%,#2bff55);box-shadow:0 0 50px rgba(47,139,255,.55)">
            <img v-if="data.coverUrl" :src="data.coverUrl" crossorigin="anonymous" :alt="`Portada de ${data.title}`" style="display:block;width:100%;height:100%;object-fit:cover;border-radius:13px">
            <div v-else style="width:100%;height:100%;border-radius:13px;background:#0b1226"></div>
          </div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:14px">
            <div style="font-size:38px;line-height:1.12;font-weight:800;color:#ffffff;text-shadow:0 0 26px rgba(47,139,255,.5)">{{ data.title }}</div>
            <div v-if="genres.length" style="display:flex;flex-wrap:wrap;gap:10px">
              <div v-for="g in genres" :key="g" style="padding:6px 14px;border-radius:8px;background:rgba(110,130,255,.16);border:1px solid rgba(140,160,255,.35);font-size:17px;color:#b9c6ff">{{ g }}</div>
            </div>
            <div v-if="data.averageLabel" style="margin-top:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 18px 36px;border-radius:18px;background:rgba(40,240,74,.08);border:1px solid rgba(40,240,74,.45);box-shadow:0 0 40px rgba(40,240,74,.18)">
              <span style="font-size:17px;letter-spacing:.24em;color:#9fb2d6">MEDIA</span>
              <span style="margin-top:12px;font-size:112px;font-weight:800;line-height:1;color:#2bff55;text-shadow:0 0 30px rgba(40,240,74,.85)">{{ data.averageLabel }}</span>
            </div>
          </div>
        </div>
      </div>

      <div v-if="gridColumns" :style="`display:grid;grid-template-columns:repeat(${gridColumns},minmax(0,1fr));gap:24px`">
        <div v-if="data.achievements" style="padding:30px 30px;border-radius:22px;border:1px solid rgba(120,170,255,.3);background:rgba(7,11,26,.78)">
          <div style="font-size:16px;letter-spacing:.24em;color:#8fa0c0;font-weight:700">LOGROS</div>
          <div style="display:flex;align-items:flex-end;justify-content:space-between;margin-top:14px">
            <div style="font-size:72px;font-weight:800;line-height:1;color:#2f9bff;text-shadow:0 0 24px rgba(47,139,255,.8)">{{ data.achievements.percent }}%</div>
            <div style="font-size:18px;color:#8fa0c0;padding-bottom:8px">{{ data.achievements.obtained }} de {{ data.achievements.total }}</div>
          </div>
          <div style="margin-top:20px;height:14px;border-radius:7px;background:rgba(255,255,255,.1)">
            <div :style="`width:${data.achievements.percent}%;height:14px;border-radius:7px;background:linear-gradient(90deg,#2f8bff,#22d3ee);box-shadow:0 0 20px rgba(47,139,255,.9)`"></div>
          </div>
        </div>
        <div v-if="showHistory" style="padding:30px 30px;border-radius:22px;border:1px solid rgba(120,170,255,.3);background:rgba(7,11,26,.78)">
          <div style="font-size:16px;letter-spacing:.24em;color:#8fa0c0;font-weight:700">HISTORIAL</div>
          <div style="display:flex;align-items:flex-end;justify-content:space-between;margin-top:14px">
            <div style="font-size:72px;font-weight:800;line-height:1;color:#ffffff;text-shadow:0 0 24px rgba(34,211,238,.8)">{{ data.hoursLabel ?? '—' }}</div>
            <div v-if="data.yearLabel" style="font-size:18px;color:#8fa0c0;padding-bottom:8px">{{ data.yearLabel }}</div>
          </div>
          <div v-if="data.rangeFull" style="margin-top:20px;font-size:18px;color:#9cc9ff">{{ data.rangeFull }}</div>
        </div>
      </div>

      <div v-if="data.description" style="padding:28px 30px;border-radius:22px;border:1px solid rgba(120,170,255,.3);background:rgba(7,11,26,.78)">
        <div style="font-size:16px;letter-spacing:.24em;color:#8fa0c0;font-weight:700">DESCRIPCIÓN</div>
        <div style="margin-top:14px;font-size:20px;line-height:1.55;color:#aebfe3">{{ data.description }}</div>
      </div>

      <div v-if="details.length" style="padding:8px 30px;border-radius:22px;border:1px solid rgba(120,170,255,.3);background:rgba(7,11,26,.78)">
        <div
          v-for="(row, i) in details"
          :key="row.label"
          :style="`display:flex;justify-content:space-between;gap:20px;padding:17px 0;font-size:22px;${i < details.length - 1 ? 'border-bottom:1px solid rgba(120,170,255,.15)' : ''}`"
        >
          <span style="color:#8fa0c0">{{ row.label }}</span>
          <span :style="`font-weight:700;color:#ffffff;${row.right ? 'text-align:right' : ''}`">{{ row.value }}</span>
        </div>
      </div>

    </div>
  </div>
</template>
