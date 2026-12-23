<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { TransactionLogRow } from "@/api";
import DetailList from "@/components/ui/DetailList.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { dash, durationText, stamp, statusText, statusTone } from "./transactionLog";

const props = defineProps<{ row?: TransactionLogRow }>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();

const details = computed(() => {
  const r = props.row;
  if (!r) return [];
  return [
    { label: t("txLog.detail.destination"), value: dash(r.destination), mono: true },
    {
      label: t("txLog.detail.protocol"),
      value: [dash(r.type), dash(r.protocol), dash(r.port)].join(" / "),
      mono: true,
    },
    { label: t("txLog.detail.sendTime"), value: stamp(r.sendTime), mono: true },
    { label: t("txLog.detail.responseTime"), value: stamp(r.responseTime), mono: true },
    { label: t("txLog.detail.duration"), value: durationText(r.responseSec), mono: true },
    { label: t("txLog.detail.createdAt"), value: stamp(r.createdAt), mono: true },
  ];
});
</script>

<template>
  <SideSheet v-model="open">
    <template v-if="row" #title>
      tl_id {{ row.id }} ·
      <StatusBadge :tone="statusTone(row.status)" class="title-badge">
        {{ statusText(row.status) }}
      </StatusBadge>
    </template>
    <template v-if="row" #subtitle>{{ dash(row.appId) }}</template>

    <template v-if="row">
      <DetailList :items="details" class="details" />

      <section>
        <div class="block-head">
          <h3 class="block-title">{{ t("txLog.detail.message") }}</h3>
          <span class="block-note">{{ t("txLog.detail.messageNote") }}</span>
        </div>
        <pre class="message font-mono">{{ dash(row.message) }}</pre>
      </section>
    </template>
  </SideSheet>
</template>

<style scoped>
.title-badge {
  vertical-align: middle;
}
.details :deep(dd) {
  word-break: break-all;
}
.details :deep(dd:first-of-type) {
  font-size: var(--gw-font-size-xs);
}
.block-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
  margin-bottom: 6px;
}
.block-title {
  margin: 0;
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
}
.block-note {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.message {
  margin: 0;
  padding: var(--gw-space-3);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-2xs);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
