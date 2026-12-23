<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";

/**
 * Text button from the design: 44px high, 8px corners, 15px text.
 * primary = solid blue, secondary = white with a grey border, danger = solid red,
 * outline-primary / outline-danger = white with a blue / red border (e.g. "เปิดกลับมา", "ลองใหม่"),
 * warning / outline-warning = solid orange / white with an orange border (e.g. "คืนค่าเริ่มต้น" and its confirm).
 */
withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "danger" | "warning" | "outline-primary" | "outline-danger" | "outline-warning";
    /** mdi icon shown before the text */
    icon?: string;
    /** sm = 40px (inside table rows), xs = 36px (inside list rows) */
    size?: "md" | "sm" | "xs";
    loading?: boolean;
    disabled?: boolean;
    block?: boolean;
    to?: RouteLocationRaw;
    type?: "button" | "submit";
  }>(),
  { variant: "secondary", size: "md", type: "button", to: undefined, icon: undefined },
);
</script>

<template>
  <v-btn
    :class="['gw-btn', `gw-btn--${variant}`, `gw-btn--${size}`]"
    :variant="variant === 'primary' || variant === 'danger' || variant === 'warning' ? 'flat' : 'outlined'"
    :color="variant === 'primary' || variant === 'outline-primary' ? 'primary' : variant === 'danger' || variant === 'outline-danger' ? 'error' : undefined"
    :prepend-icon="icon"
    :loading="loading"
    :disabled="disabled"
    :block="block"
    :to="to"
    :type="type"
    rounded="lg"
  >
    <slot />
  </v-btn>
</template>

<style scoped>
.gw-btn {
  height: var(--gw-control-height) !important;
  padding: 0 var(--gw-space-4);
  font-size: var(--gw-font-size);
  border-radius: var(--gw-radius-control) !important;
}
.gw-btn--sm {
  height: var(--gw-icon-button) !important;
  padding: 0 var(--gw-space-3);
  font-size: var(--gw-font-size-sm);
}
.gw-btn--xs {
  height: var(--gw-control-height-sm) !important;
  padding: 0 var(--gw-space-3);
  font-size: var(--gw-font-size-xs);
}
.gw-btn--secondary {
  color: var(--gw-text);
  background: var(--gw-surface);
  border-color: var(--gw-input-border);
  font-weight: 400;
}
.gw-btn--outline-primary {
  background: var(--gw-surface);
  border-color: var(--gw-primary);
}
.gw-btn--outline-danger {
  background: var(--gw-surface);
  border-color: var(--gw-danger);
}
.gw-btn--warning {
  color: var(--gw-on-primary);
  background: var(--gw-warning-accent);
  font-weight: 600;
}
.gw-btn--outline-warning {
  color: var(--gw-badge-warning-fg);
  background: var(--gw-surface);
  border-color: var(--gw-warning-border-strong);
}
/* Disabled solid buttons go grey, as in the design */
.gw-btn--primary.v-btn--disabled,
.gw-btn--danger.v-btn--disabled,
.gw-btn--warning.v-btn--disabled {
  background: var(--gw-disabled) !important;
  color: var(--gw-on-primary) !important;
  opacity: 1;
}
.gw-btn.v-btn--disabled :deep(.v-btn__overlay) {
  opacity: 0;
}
</style>
