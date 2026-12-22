<script setup lang="ts">
/**
 * A form field as in the design: 13px grey label above the input (put a Vuetify input with
 * class="gw-field" density="compact" in the slot). The <label> wraps the input, so it names it.
 * group: for a button group (SegmentedFilter) — a <div> instead, since a <label> would pass
 * clicks on its text to the first button. The group names itself (its own aria-label).
 */
defineProps<{ label: string; required?: boolean; group?: boolean }>();
</script>

<template>
  <component :is="group ? 'div' : 'label'" class="gw-form-field">
    <span class="gw-form-field__label">
      {{ label }}<span v-if="required" class="gw-form-field__req"> *</span>
    </span>
    <slot />
  </component>
</template>

<style scoped>
.gw-form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.gw-form-field__label {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.gw-form-field__req {
  color: var(--gw-danger);
}
</style>
