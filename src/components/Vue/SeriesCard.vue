<script setup lang="ts">
import { computed } from 'vue';
import { textClass, tmdbImdbBand, averageScore } from '../../utils/ratingBands';
import { imageSources, posterSources } from '../../utils/mediaImages';
import FallbackImage from './SteamHeaderImage.vue';

interface SeriesEntry {
  id: number;
  trakt_slug: string;
  season_number: number;
  year_watched: number;
  platform: string;
  status_viewed: string;
  /** Watched again: the first time is another card */
  rewatch?: boolean;
  title: string;
  year: number;
  genres: string;
  network: string;
  runtime: number;
  poster: string;
  poster_trakt: string | null;
  thumb: string;
  imdb_id: string;
  season_poster: string;
  season_poster_trakt: string;
  rating_tmdb: number | null;
  rating_imdb: number | null;
  rating_personal: number | null;
}

const props = defineProps<{
  series: SeriesEntry;
}>();

// Póster de la temporada y, si falta o falla, el de la serie
// (cada uno, primero el de Trakt y después el de TMDB)
const posters = computed(() => [...new Set([
  ...posterSources(props.series.season_poster_trakt, props.series.season_poster),
  ...posterSources(props.series.poster_trakt, props.series.poster),
])]);
const backgroundSources = computed(() => imageSources(props.series.thumb, props.series.season_poster, props.series.poster));

// Un único badge de promedio en vez de tres scores por separado (TMDB, IMDb,
// Mi score): promedia los que existan e ignora los que faltan.
const avgScore = computed(() =>
  averageScore([props.series.rating_tmdb, props.series.rating_imdb, props.series.rating_personal])
);

const avgSources = computed(() => {
  const sources: string[] = [];
  if (props.series.rating_tmdb != null) sources.push('TMDB');
  if (props.series.rating_imdb != null) sources.push('IMDb');
  if (props.series.rating_personal != null) sources.push('Mi score');
  return sources;
});

const avgLabel = computed(() => `Promedio: ${avgScore.value} de 100 (${avgSources.value.join(', ')})`);

const genres = props.series.genres
  ? props.series.genres.split(',').map(s => s.trim()).filter(Boolean).slice(0, 3)
  : [];
</script>

<template>
  <a :href="`/series/${series.trakt_slug}`" class="block h-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-indigo rounded-xl" :aria-label="`${series.title || series.trakt_slug} T${series.season_number}, ${series.platform}${series.rewatch ? ', repetida' : ''}`">
  <article
    class="group relative border border-border-default rounded-xl overflow-hidden transition-all duration-200 hover:border-border-hover h-full flex flex-col cursor-pointer"
  >
    <!-- Thumb/poster background (decorative) -->
    <div class="absolute inset-0 z-0 bg-surface-1" aria-hidden="true">
      <FallbackImage
        :sources="backgroundSources"
        class="w-full h-full object-cover object-top scale-105 group-hover:opacity-30 group-hover:blur-sm transition-all duration-300"
        loading="lazy"
      />
      <div v-if="backgroundSources.length" class="absolute inset-0 bg-linear-to-t from-surface-0 via-surface-0/95 to-surface-0/92" />
    </div>

    <div class="relative z-10 flex gap-4 p-2 flex-1">
      <!-- Poster -->
      <div class="shrink-0">
        <FallbackImage
          :sources="posters"
          :alt="`Poster de ${series.title || series.trakt_slug} T${series.season_number}`"
          class="w-20 sm:w-24 rounded-lg object-cover aspect-[2/3] bg-surface-3"
          :style="{ viewTransitionName: `series-poster-${series.trakt_slug}` }"
          loading="lazy"
          width="96"
          height="144"
        >
          <template #fallback>
            <div
              class="w-20 sm:w-24 rounded-lg aspect-[2/3] bg-surface-3 flex flex-col items-center justify-center gap-2 text-text-secondary"
              aria-hidden="true"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" /><line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="2" y1="7" x2="7" y2="7" /><line x1="2" y1="17" x2="7" y2="17" /><line x1="17" y1="7" x2="22" y2="7" /><line x1="17" y1="17" x2="22" y2="17" />
              </svg>
              <span class="text-[10px]">Sin imagen</span>
            </div>
          </template>
        </FallbackImage>
      </div>

      <!-- Info -->
      <div class="flex-1 min-w-0 flex flex-col">
        <!-- Title + Season badge -->
        <div class="flex items-start justify-between gap-2 mb-1">
          <h3 class="text-sm font-semibold text-text-primary leading-snug line-clamp-2">
            {{ series.title || series.trakt_slug }}
          </h3>
          <span class="shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-md border text-neon-indigo border-neon-indigo/30 bg-neon-indigo/10">
            T{{ series.season_number }}
          </span>
        </div>

        <!-- Meta: platform + network + year -->
        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary mb-2">
          <span v-if="series.platform" class="capitalize">{{ series.platform }}</span>
          <template v-if="series.platform && series.network">
            <span class="text-surface-4" aria-hidden="true">&middot;</span>
          </template>
          <span v-if="series.network">{{ series.network }}</span>
          <template v-if="(series.platform || series.network) && series.year">
            <span class="text-surface-4" aria-hidden="true">&middot;</span>
          </template>
          <span v-if="series.year">{{ series.year }}</span>
        </div>

        <!-- Genre tags -->
        <div v-if="genres.length" class="flex flex-wrap gap-1 mb-2" role="list" aria-label="Géneros">
          <span
            v-for="g in genres"
            :key="g"
            role="listitem"
            class="text-[10px] text-text-secondary bg-surface-3/80 px-1.5 py-0.5 rounded capitalize"
          >
            {{ g }}
          </span>
        </div>

        <!-- Spacer -->
        <div class="flex-1" />

        <!-- Status + Score + Actions -->
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-1.5">
            <!-- Status badge -->
            <span
              v-if="series.rewatch"
              class="text-[10px] font-medium px-2 py-0.5 rounded-md border text-neon-cyan border-neon-cyan/30 bg-neon-cyan/10"
            >
              Repetida
            </span>
            <span
              v-else
              :class="series.status_viewed === 'completed'
                ? 'text-neon-green border-neon-green/30 bg-neon-green/10'
                : 'text-neon-yellow border-neon-yellow/30 bg-neon-yellow/10'"
              class="text-[10px] font-medium px-2 py-0.5 rounded-md border capitalize"
            >
              {{ series.status_viewed }}
            </span>
            <!-- Average score (TMDB/IMDb/personal) -->
            <span
              v-if="avgScore !== null"
              :class="textClass[tmdbImdbBand(avgScore)]"
              class="inline-flex items-center gap-0.5 font-bold text-[10px]"
              :aria-label="avgLabel"
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
                <path d="M12 2l2.9 6.26 6.6.79-4.9 4.62 1.3 6.83L12 17.2l-5.9 3.3 1.3-6.83L2.5 9.05l6.6-.79L12 2z" />
              </svg>
              {{ avgScore }}
            </span>
          </div>
          <div class="flex items-center gap-1">
            <!-- Trakt link -->
            <a
              :href="`https://trakt.tv/shows/${series.trakt_slug}`"
              target="_blank"
              rel="noopener noreferrer"
              class="w-6 h-6 flex items-center justify-center rounded-md text-text-secondary hover:text-neon-indigo hover:bg-neon-indigo/10 transition-colors cursor-pointer"
              :aria-label="`Ver ${series.title || series.trakt_slug} en Trakt`"
              @click.stop
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </div>
  </article>
  </a>
</template>
