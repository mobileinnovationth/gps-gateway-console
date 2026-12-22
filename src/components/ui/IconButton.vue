<script setup lang="ts">
/**
 * 40×40 icon-only button from the design. `label` is required: it is the aria-label, and the tooltip unless `tip` is set.
 * default = white with a grey border, danger = red icon and light red border, ghost = grey fill, no border (close).
 */
withDefaults(
  defineProps<{
    icon: string;
    label: string;
    tone?: "default" | "danger" | "ghost";
    disabled?: boolean;
    /** Short tooltip, e.g. "Update" when the label is "Update 8601…" */
    tip?: string;
    /** Show a tooltip (off for obvious buttons like close) */
    tooltip?: boolean;
  }>(),
  { tone: "default", tooltip: true, tip: undefined },
);
</script>

<template>
  <v-btn
    v-tooltip="tooltip ? (tip ?? label) : undefined"
    :class="['gw-icon-btn', `gw-icon-btn--${tone}`]"
    :icon="icon"
    :aria-label="label"
    :disabled="disabled"
    :variant="tone === 'ghost' ? 'flat' : 'outlined'"
    :color="tone === 'danger' ? 'error' : undefined"
    rounded="lg"
    size="small"
  />
</template>

<style scoped>
.gw-icon-btn {
  width: var(--gw-icon-button) !important;
  height: var(--gw-icon-button) !important;
  border-radius: var(--gw-radius-control) !important;
  background: var(--gw-surface);
  color: var(--gw-text);
  font-size: 15px;
}
.gw-icon-btn--default {
  border-color: var(--gw-input-border);
}
.gw-icon-btn--danger {
  color: var(--gw-danger) !important;
  border-color: var(--gw-danger-border) !important;
}
.gw-icon-btn--ghost {
  background: var(--gw-surface-soft) !important;
}
</style>
