<script setup lang="ts">
/**
 * White card from the design (12px corners, grey border).
 * `label` names the section for screen readers. `flush` drops the padding (for a table),
 * and the `header` slot adds a bar on top with a divider (e.g. result count + Export).
 */
defineProps<{ label?: string; flush?: boolean }>();
</script>

<template>
  <section :class="['gw-card', { 'gw-card--flush': flush }]" :aria-label="label">
    <div v-if="$slots.header" class="gw-card__header"><slot name="header" /></div>
    <slot />
  </section>
</template>

<style scoped>
.gw-card {
  padding: var(--gw-space-4) var(--gw-space-5);
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-card);
}
.gw-card--flush {
  padding: 0;
  overflow: hidden;
}
.gw-card__header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
  padding: var(--gw-space-3) var(--gw-space-4);
  border-bottom: 1px solid var(--gw-border);
  font-size: var(--gw-font-size-sm);
}
</style>
