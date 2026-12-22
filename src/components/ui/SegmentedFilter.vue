<script setup lang="ts" generic="V extends string">
/**
 * Segmented filter from the design: a grey track of toggle buttons (aria-pressed), each with an optional count.
 * The selected one is a white pill. tabs = switches between views (role="tablist" / aria-selected).
 */
defineProps<{
  options: { value: V; label: string; count?: number; disabled?: boolean }[];
  /** Accessible name of the group, e.g. "สถานะ" */
  label: string;
  tabs?: boolean;
}>();
const model = defineModel<V>({ required: true });
</script>

<template>
  <div :role="tabs ? 'tablist' : 'group'" :aria-label="label" class="gw-segmented">
    <v-btn
      v-for="o in options"
      :key="o.value"
      :class="['gw-segment', { 'gw-segment--on': model === o.value }]"
      :role="tabs ? 'tab' : undefined"
      :aria-pressed="tabs ? undefined : model === o.value"
      :aria-selected="tabs ? model === o.value : undefined"
      :disabled="o.disabled"
      variant="text"
      @click="model = o.value"
    >
      {{ o.label }}
      <span v-if="o.count != null" class="gw-segment__count">{{ o.count }}</span>
    </v-btn>
  </div>
</template>

<style scoped>
.gw-segmented {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-1);
  padding: var(--gw-space-1);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface-soft);
}
.gw-segment {
  height: var(--gw-segment-height) !important;
  padding: 0 var(--gw-space-3);
  border-radius: var(--gw-radius-control) !important;
  color: var(--gw-text);
  font-size: var(--gw-font-size-sm);
  font-weight: 400;
}
.gw-segment--on {
  background: var(--gw-surface);
  font-weight: 600;
  box-shadow: 0 0 0 1px var(--gw-input-border);
}
.gw-segment--on :deep(.v-btn__overlay) {
  opacity: 0;
}
.gw-segment__count {
  margin-left: var(--gw-space-1);
  color: var(--gw-text-3);
  font-weight: 400;
}
</style>
