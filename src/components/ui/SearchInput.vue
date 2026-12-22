<script setup lang="ts">
/**
 * Search box from the design: 44px, magnifier on the left. `label` is the input's aria-label
 * and, unless `placeholder` is set, its placeholder too.
 */
defineProps<{
  label: string;
  placeholder?: string;
  /** Monospace text, for Serial / ID searches */
  mono?: boolean;
  disabled?: boolean;
}>();
const model = defineModel<string>({ default: "" });
</script>

<template>
  <v-text-field
    v-model="model"
    :class="['gw-search', 'gw-field', { 'font-mono': mono }]"
    type="search"
    :aria-label="label"
    :placeholder="placeholder ?? label"
    :disabled="disabled"
    prepend-inner-icon="mdi-magnify"
    variant="outlined"
    density="compact"
    rounded="lg"
    clearable
    hide-details
    @click:clear="model = ''"
  />
</template>

<style scoped>
.gw-search :deep(.v-field__prepend-inner .v-icon) {
  color: var(--gw-text-3);
  opacity: 1;
}
/* The browser's own clear button would sit next to Vuetify's */
.gw-search :deep(input::-webkit-search-cancel-button) {
  display: none;
}
</style>
