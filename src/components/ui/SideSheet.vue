<script setup lang="ts">
import { computed, useId } from "vue";
import { useDisplay } from "vuetify";
import { useI18n } from "vue-i18n";
import IconButton from "./IconButton.vue";

/**
 * Detail sheet from the design: slides in over the page from the right (560px, full width on phones),
 * title and subtitle with a close button, then the content. Esc or a click outside closes it.
 * Use the `title` / `subtitle` slots for rich headings (badges, monospace).
 */
const props = withDefaults(defineProps<{ title?: string; width?: number }>(), { title: "", width: 560 });
const open = defineModel<boolean>({ default: false });
const { t } = useI18n();
const titleId = useId();
// Never wider than the screen
const display = useDisplay();
const sheetWidth = computed(() => Math.min(props.width, display.width.value));
</script>

<template>
  <v-navigation-drawer
    v-model="open"
    location="right"
    temporary
    :width="sheetWidth"
    class="gw-sheet"
    role="dialog"
    aria-modal="true"
    :aria-labelledby="titleId"
    @keydown.esc="open = false"
  >
    <div class="gw-sheet__inner">
      <header class="gw-sheet__head">
        <div class="gw-sheet__titles">
          <h2 :id="titleId" class="gw-sheet__title"><slot name="title">{{ title }}</slot></h2>
          <div v-if="$slots.subtitle" class="gw-sheet__sub"><slot name="subtitle" /></div>
        </div>
        <IconButton icon="mdi-close" :label="t('common.close')" tone="ghost" :tooltip="false" @click="open = false" />
      </header>
      <slot />
    </div>
  </v-navigation-drawer>
</template>

<style scoped>
.gw-sheet {
  box-shadow: -8px 0 32px rgba(0, 0, 0, 0.15) !important;
}
.gw-sheet__inner {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
  padding: var(--gw-space-5);
  color: var(--gw-text);
}
.gw-sheet__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--gw-space-2);
}
.gw-sheet__titles {
  min-width: 0;
}
.gw-sheet__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.gw-sheet__sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
</style>
