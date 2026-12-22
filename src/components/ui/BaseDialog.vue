<script setup lang="ts">
import { useId } from "vue";
import { useI18n } from "vue-i18n";
import IconButton from "./IconButton.vue";

/**
 * Dialog from the design: 600px wide, 14px corners, a title and subtitle with a close button,
 * the body, and buttons in a footer. It closes only through its buttons (persistent),
 * since the dialogs here confirm actions.
 */
withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    subtitle?: string;
    maxWidth?: number;
    /** Disable the close button, e.g. while work is running */
    closeDisabled?: boolean;
  }>(),
  { maxWidth: 600, subtitle: undefined },
);
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const titleId = useId();
</script>

<template>
  <!-- v-dialog gives its content role="dialog" and aria-modal; the title names it -->
  <v-dialog
    :model-value="open"
    :max-width="maxWidth"
    persistent
    scrollable
    :content-props="{ 'aria-labelledby': titleId }"
  >
    <div class="gw-dialog">
      <header class="gw-dialog__head">
        <div class="gw-dialog__titles">
          <h2 :id="titleId" class="gw-dialog__title">{{ title }}</h2>
          <p v-if="subtitle" class="gw-dialog__sub">{{ subtitle }}</p>
          <slot name="note" />
        </div>
        <IconButton
          icon="mdi-close"
          :label="t('common.close')"
          tone="ghost"
          :tooltip="false"
          :disabled="closeDisabled"
          @click="emit('close')"
        />
      </header>
      <div class="gw-dialog__body">
        <slot />
      </div>
      <footer v-if="$slots.actions" class="gw-dialog__actions">
        <slot name="actions" />
      </footer>
    </div>
  </v-dialog>
</template>

<style scoped>
.gw-dialog {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 128px);
  background: var(--gw-surface);
  color: var(--gw-text);
  border-radius: var(--gw-radius-dialog);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.18);
  overflow: hidden;
}
.gw-dialog__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--gw-space-2);
  padding: 18px var(--gw-space-5);
  border-bottom: 1px solid var(--gw-border);
}
.gw-dialog__titles {
  min-width: 0;
}
.gw-dialog__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}
.gw-dialog__sub {
  margin: 2px 0 0;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
  overflow-wrap: anywhere;
}
.gw-dialog__body {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-3);
  padding: var(--gw-space-4) var(--gw-space-5);
  overflow-y: auto;
}
.gw-dialog__actions {
  display: flex;
  gap: var(--gw-space-2);
  padding: 14px var(--gw-space-5);
  border-top: 1px solid var(--gw-border);
}
/* Footer buttons: 46px; class="gw-dialog-btn--wide" takes twice the space (the main action) */
.gw-dialog__actions :deep(.gw-btn) {
  flex: 1 1 0;
  height: var(--gw-dialog-button) !important;
}
.gw-dialog__actions :deep(.gw-dialog-btn--wide) {
  flex: 2 1 0;
}
</style>
