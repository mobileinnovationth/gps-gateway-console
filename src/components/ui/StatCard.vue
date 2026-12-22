<script setup lang="ts">
/**
 * Number card from the design: a small grey label over a large number, and an optional line under it.
 * tone colors the number; large is the 26px summary style (Proxy Support).
 * With `pressed` set it is a toggle button (aria-pressed), e.g. a per-proxy filter; the pressed card gets a blue
 * border (and, when large, the design's soft ring). A colored number keeps its tone when pressed.
 */
const props = defineProps<{
  label: string;
  value: number | string;
  sub?: string;
  tone?: "default" | "primary" | "success" | "warning" | "danger";
  large?: boolean;
  pressed?: boolean;
}>();
defineEmits<{ click: [] }>();
const shown = () => (typeof props.value === "number" ? props.value.toLocaleString() : props.value);
</script>

<template>
  <button
    v-if="pressed !== undefined"
    type="button"
    :class="['gw-stat', 'gw-stat--button', `gw-stat--${tone ?? 'default'}`, { 'gw-stat--on': pressed, 'gw-stat--large': large }]"
    :aria-pressed="pressed"
    @click="$emit('click')"
  >
    <span class="gw-stat__label">{{ label }}</span>
    <span class="gw-stat__value">{{ shown() }}</span>
    <span v-if="sub" class="gw-stat__sub">{{ sub }}</span>
  </button>
  <div v-else :class="['gw-stat', `gw-stat--${tone ?? 'default'}`, { 'gw-stat--large': large }]">
    <span class="gw-stat__label">{{ label }}</span>
    <span class="gw-stat__value">{{ shown() }}</span>
    <span v-if="sub" class="gw-stat__sub">{{ sub }}</span>
  </div>
</template>

<style scoped>
.gw-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 64px;
  padding: 10px 14px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface);
  color: var(--gw-text);
  font: inherit;
  text-align: left;
}
.gw-stat--button {
  cursor: pointer;
}
.gw-stat--button:disabled {
  cursor: default;
  opacity: 0.6;
}
.gw-stat--button:focus-visible {
  outline: 2px solid var(--gw-primary);
  outline-offset: 2px;
}
.gw-stat--on {
  border-color: var(--gw-primary);
  background: var(--gw-selected-row);
}
/* Monitoring summary cards: 2px blue border + 3px soft ring, white fill */
.gw-stat--large.gw-stat--on {
  background: var(--gw-surface);
  box-shadow:
    inset 0 0 0 1px var(--gw-primary),
    0 0 0 3px var(--gw-primary-soft);
}
.gw-stat__label {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.gw-stat__value {
  font-size: 22px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.gw-stat__sub {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
  overflow-wrap: anywhere;
}
.gw-stat--large {
  padding: 14px var(--gw-space-4);
  border-radius: var(--gw-radius-card);
}
.gw-stat--large .gw-stat__label {
  color: var(--gw-text-3);
}
.gw-stat--large .gw-stat__value {
  font-size: 26px;
}
.gw-stat--primary .gw-stat__value,
.gw-stat--default.gw-stat--on:not(.gw-stat--large) .gw-stat__value {
  color: var(--gw-primary);
}
.gw-stat--success .gw-stat__value {
  color: var(--gw-badge-success-fg);
}
.gw-stat--warning .gw-stat__value {
  color: var(--gw-badge-warning-fg);
}
.gw-stat--danger .gw-stat__value {
  color: var(--gw-danger);
}
</style>
