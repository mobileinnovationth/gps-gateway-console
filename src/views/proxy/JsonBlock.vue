<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { pretty } from "./registration";

/** A titled, copyable JSON (or text) block for the registration sheets. */
const props = defineProps<{ label: string; hint?: string; value: unknown }>();
const { t } = useI18n();

async function copy() {
  try {
    await navigator.clipboard.writeText(pretty(props.value));
  } catch {
    // clipboard unavailable (insecure context)
  }
}
</script>

<template>
  <section>
    <div class="json-head">
      <span class="json-head__label">{{ label }}</span>
      <span class="json-head__side">
        <span v-if="hint" class="json-head__hint">{{ hint }}</span>
        <v-btn
          v-tooltip="t('devReg.copy')"
          size="x-small"
          variant="text"
          icon="mdi-content-copy"
          :aria-label="`${t('devReg.copy')} ${label}`"
          @click="copy"
        />
      </span>
    </div>
    <pre class="json font-mono">{{ pretty(value) }}</pre>
  </section>
</template>

<style scoped>
.json-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
  margin-bottom: 6px;
}
.json-head__label {
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
}
.json-head__side {
  display: inline-flex;
  align-items: center;
  gap: var(--gw-space-1);
}
.json-head__hint {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.json {
  max-height: 360px;
  margin: 0;
  padding: var(--gw-space-3);
  overflow: auto;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-2xs);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
