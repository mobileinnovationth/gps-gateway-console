<script setup lang="ts">
import { useId } from "vue";
import { useI18n } from "vue-i18n";
import IconButton from "./IconButton.vue";

/**
 * Side panel from the design: a card beside the list (it wraps below it on narrow screens),
 * with a title, a subtitle and a close button. Esc closes it.
 */
defineProps<{ title: string; subtitle?: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const titleId = useId();
</script>

<template>
  <aside class="gw-drawer" :aria-labelledby="titleId" @keydown.esc="emit('close')">
    <header class="gw-drawer__head">
      <div class="gw-drawer__titles">
        <h2 :id="titleId" class="gw-drawer__title">{{ title }}</h2>
        <p v-if="subtitle" class="gw-drawer__sub">{{ subtitle }}</p>
      </div>
      <IconButton icon="mdi-close" :label="t('common.close')" tone="ghost" :tooltip="false" @click="emit('close')" />
    </header>
    <div class="gw-drawer__body">
      <slot />
    </div>
    <footer v-if="$slots.actions" class="gw-drawer__actions">
      <slot name="actions" />
    </footer>
  </aside>
</template>

<style scoped>
.gw-drawer {
  flex: 1 1 360px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-card);
  color: var(--gw-text);
}
.gw-drawer__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--gw-space-2);
  padding: var(--gw-space-4) var(--gw-space-5);
  border-bottom: 1px solid var(--gw-border);
}
.gw-drawer__titles {
  min-width: 0;
}
.gw-drawer__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}
.gw-drawer__sub {
  margin: 2px 0 0;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
  overflow-wrap: anywhere;
}
.gw-drawer__body {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
  padding: var(--gw-space-4) var(--gw-space-5);
}
.gw-drawer__actions {
  display: flex;
  gap: var(--gw-space-2);
  padding: 0 var(--gw-space-5) var(--gw-space-4);
}
</style>
