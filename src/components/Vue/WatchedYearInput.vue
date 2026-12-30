<script setup lang="ts">
import { computed } from 'vue';
import { NO_YEAR } from '../../utils/watchedYear';

defineProps<{
  id: string;
  accent: 'emerald' | 'indigo';
  /** Taller, to match the fields of the add forms */
  tall?: boolean;
  /** A year is needed: "Sin año" is not offered */
  dated?: boolean;
}>();

const model = defineModel<number | ''>({ required: true });

const year = computed({
  get: () => (model.value === NO_YEAR ? '' : model.value),
  set: (value) => { model.value = value; },
});
const noYear = computed({
  get: () => model.value === NO_YEAR,
  set: (value) => { model.value = value ? NO_YEAR : new Date().getFullYear(); },
});
</script>

<template>
  <div>
    <input
      :id="id"
      v-model="year"
      type="number"
      min="1900"
      max="2100"
      :required="!noYear"
      :disabled="noYear"
      :placeholder="noYear ? 'Sin año' : ''"
      class="w-full bg-surface-2 border border-border-input rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
      :class="[tall ? 'px-3 py-2' : 'px-2.5 py-1.5', accent === 'emerald' ? 'focus:border-neon-emerald/50' : 'focus:border-neon-indigo/50']"
    />
    <label v-if="!dated" class="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-text-secondary cursor-pointer">
      <input
        v-model="noYear"
        type="checkbox"
        class="cursor-pointer"
        :class="accent === 'emerald' ? 'accent-neon-emerald' : 'accent-neon-indigo'"
      />
      Sin año
    </label>
  </div>
</template>
