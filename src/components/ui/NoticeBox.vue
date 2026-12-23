<script setup lang="ts">
/**
 * Colored message box from the design, e.g. the PARTIAL_SUCCESS banner, the
 * "range over 24 hours" alert or the "event lines" note.
 * danger boxes are role="alert", the rest role="status". The optional title is bold.
 */
withDefaults(defineProps<{ tone?: "warning" | "danger" | "info" | "neutral" | "success"; title?: string }>(), {
  tone: "warning",
  title: undefined,
});
</script>

<template>
  <div :class="['gw-notice', `gw-notice--${tone}`]" :role="tone === 'danger' ? 'alert' : 'status'">
    <strong v-if="title || $slots.title" class="gw-notice__title"><slot name="title">{{ title }}</slot></strong>
    <slot />
  </div>
</template>

<style scoped>
.gw-notice {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: var(--gw-space-3) var(--gw-space-4);
  font-size: var(--gw-font-size-sm);
  border-radius: var(--gw-radius-box);
  overflow-wrap: anywhere;
}
.gw-notice--warning {
  color: var(--gw-badge-warning-fg);
  background: var(--gw-badge-warning-bg);
}
.gw-notice--danger {
  color: var(--gw-danger);
  background: var(--gw-danger-soft);
}
.gw-notice--info {
  color: var(--gw-primary);
  background: var(--gw-primary-soft);
}
.gw-notice--success {
  color: var(--gw-badge-success-fg);
  background: var(--gw-badge-success-bg);
}
.gw-notice--neutral {
  color: var(--gw-text-2);
  background: var(--gw-surface-soft);
}
.gw-notice__title {
  font-weight: 600;
}
</style>
