<script setup lang="ts">
/**
 * Imagen (decorativa salvo que reciba `alt`) con cadena de respaldo: si una fuente da error pasa a la
 * siguiente, y cuando se acaban renderiza el slot `fallback`. Las fuentes salen
 * de `steamHeaderCandidates()` en Steam y de `posterSources()` / `imageSources()` en películas y series. Los atributos (class, loading…) van al <img>.
 */
import { onMounted, ref, watch } from 'vue';

defineOptions({ inheritAttrs: false });

const props = defineProps<{ sources: string[] }>();

const index = ref(0);

watch(() => props.sources.join('|'), () => { index.value = 0; });

/** Avanza solo si la que falló es la actual: un mismo fallo puede avisar dos veces. */
function next(failed: string | null) {
  if (failed === props.sources[index.value]) index.value++;
}

// En páginas con SSR la imagen puede fallar antes de que Vue escuche su error
const img = ref<HTMLImageElement | null>(null);
onMounted(() => {
  if (img.value?.complete && !img.value.naturalWidth) next(img.value.getAttribute('src'));
});
</script>

<template>
  <img
    v-if="index < sources.length"
    ref="img"
    :key="sources[index]"
    :src="sources[index]"
    alt=""
    v-bind="$attrs"
    @error="next(($event.target as HTMLImageElement).getAttribute('src'))"
  />
  <slot v-else name="fallback" />
</template>
