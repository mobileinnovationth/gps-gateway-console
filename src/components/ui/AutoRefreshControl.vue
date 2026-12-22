<script setup lang="ts">
/**
 * Header controls of the monitoring pages, as in the design:
 * "อัปเดต 10:52:00 · รีเฟรชอัตโนมัติทุก 1 นาที · อีก 0:42", the interval select and the "รีเฟรช" button.
 * Pair with useAutoRefresh: v-model = its interval, countdown = its countdown.
 */
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { AUTO_REFRESH_OPTIONS } from "@/composables/useAutoRefresh";
import BaseButton from "./BaseButton.vue";

const interval = defineModel<number>({ required: true });
const props = defineProps<{
  /** Time of the last load, e.g. 10:52:00 */
  updatedAt?: string;
  countdown?: number;
  loading?: boolean;
  /** The refresh button is off, e.g. before a destination is picked */
  disabled?: boolean;
}>();
defineEmits<{ refresh: [] }>();

const { t } = useI18n();

const label = (sec: number) =>
  sec === 0
    ? t("common.autoRefresh.optOff")
    : sec < 60
      ? t("common.autoRefresh.sec", { n: sec })
      : t("common.autoRefresh.min", { n: sec / 60 });

const options = computed(() => AUTO_REFRESH_OPTIONS.map((v) => ({ title: label(v), value: v })));

/** m:ss, e.g. 0:42 / 4:59 */
const left = computed(() => {
  const s = Math.max(0, props.countdown ?? 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
});
</script>

<template>
  <div class="gw-auto-refresh">
    <span class="gw-auto-refresh__note" aria-live="off">
      <template v-if="updatedAt">{{ t("common.autoRefresh.updated", { at: updatedAt }) }} · </template>
      <template v-if="interval">
        {{ t("common.autoRefresh.every", { every: label(interval) }) }}
        <template v-if="countdown != null">
          · <strong class="gw-auto-refresh__left">{{ t("common.autoRefresh.nextIn", { time: left }) }}</strong>
        </template>
      </template>
      <template v-else>{{ t("common.autoRefresh.off") }}</template>
    </span>
    <v-select
      v-model="interval"
      :items="options"
      :aria-label="t('common.autoRefresh.label')"
      density="compact"
      variant="outlined"
      hide-details
      class="gw-field gw-field--sm gw-auto-refresh__select"
    />
    <BaseButton variant="secondary" size="sm" :loading="loading" :disabled="disabled" @click="$emit('refresh')">
      {{ t("common.refresh") }}
    </BaseButton>
  </div>
</template>

<style scoped>
.gw-auto-refresh {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.gw-auto-refresh__left {
  color: var(--gw-text);
  font-variant-numeric: tabular-nums;
}
.gw-auto-refresh__select {
  flex: 0 0 120px;
}
</style>
