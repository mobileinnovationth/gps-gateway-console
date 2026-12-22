<script setup lang="ts">
/** Label / value pairs in two columns (grey labels), as in the design's detail sheets. */
withDefaults(
  defineProps<{
    items: { label: string; value: unknown; mono?: boolean }[];
    labelWidth?: number;
  }>(),
  { labelWidth: 130 },
);
</script>

<template>
  <dl class="gw-details" :style="{ gridTemplateColumns: `${labelWidth}px minmax(0, 1fr)` }">
    <template v-for="f in items" :key="f.label">
      <dt>{{ f.label }}</dt>
      <dd :class="{ 'font-mono': f.mono }">{{ f.value }}</dd>
    </template>
  </dl>
</template>

<style scoped>
.gw-details {
  display: grid;
  gap: 6px var(--gw-space-3);
  margin: 0;
  font-size: var(--gw-font-size-sm);
}
.gw-details dt {
  color: var(--gw-text-3);
}
.gw-details dd {
  margin: 0;
  min-width: 0;
  word-break: break-all;
}
</style>
