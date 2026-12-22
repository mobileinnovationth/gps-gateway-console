<script setup lang="ts">
/**
 * Page heading from the design: breadcrumb, 26px title, optional description,
 * and actions (e.g. Export / Add) on the right; wraps below on narrow screens.
 */
defineProps<{ breadcrumb?: string; title: string }>();
</script>

<template>
  <div class="gw-page-head">
    <div v-if="breadcrumb" class="gw-page-head__crumb">{{ breadcrumb }}</div>
    <div class="gw-page-head__row">
      <div>
        <h1 class="page-title">{{ title }}</h1>
        <p v-if="$slots.description" class="gw-page-head__desc"><slot name="description" /></p>
      </div>
      <div v-if="$slots.actions" class="gw-page-head__actions"><slot name="actions" /></div>
    </div>
  </div>
</template>

<style scoped>
.gw-page-head__crumb {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.gw-page-head__row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: var(--gw-space-3);
  margin: var(--gw-space-1) 0 var(--gw-space-5);
}
.gw-page-head__desc {
  margin: 2px 0 0;
  color: var(--gw-text-2);
}
.gw-page-head__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-2);
}
</style>
