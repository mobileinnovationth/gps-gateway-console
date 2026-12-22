<script setup lang="ts">
/** Badge from the design: 12px semibold text on a light fill. pill = status, tag = small square label (e.g. register type). */
export type BadgeTone = "success" | "warning" | "neutral" | "primary" | "danger" | "purple";

withDefaults(defineProps<{ tone?: BadgeTone; shape?: "pill" | "tag" }>(), { tone: "neutral", shape: "pill" });
</script>

<template>
  <span :class="['gw-badge', `gw-badge--${tone}`, { 'gw-badge--tag': shape === 'tag' }]"><slot /></span>
</template>

<style scoped>
.gw-badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: var(--gw-radius-pill);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}
.gw-badge--tag {
  padding: 1px 8px;
  border-radius: var(--gw-radius-tag);
}
.gw-badge--success {
  background: var(--gw-badge-success-bg);
  color: var(--gw-badge-success-fg);
}
.gw-badge--warning {
  background: var(--gw-badge-warning-bg);
  color: var(--gw-badge-warning-fg);
}
.gw-badge--neutral {
  background: var(--gw-badge-neutral-bg);
  color: var(--gw-badge-neutral-fg);
}
.gw-badge--primary {
  background: var(--gw-badge-primary-bg);
  color: var(--gw-badge-primary-fg);
}
.gw-badge--purple {
  background: var(--gw-badge-purple-bg);
  color: var(--gw-badge-purple-fg);
}
.gw-badge--danger {
  background: var(--gw-badge-danger-bg);
  color: var(--gw-badge-danger-fg);
}
</style>
