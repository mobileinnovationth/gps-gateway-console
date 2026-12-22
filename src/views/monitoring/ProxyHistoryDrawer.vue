<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { DeviceProxyHistoryResponse } from "@/api";
import DetailList from "@/components/ui/DetailList.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { dateTimeMs, durationText } from "./lastStatus";
import {
  driverOf,
  PROXY_SEND_TONE,
  PROXY_SLOW_SEC,
  sendDelay,
  sendState,
} from "./proxyHistory";

const props = defineProps<{ row?: DeviceProxyHistoryResponse }>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();

/** "—" for null, undefined and blank strings */
const dash = (v: unknown) =>
  v == null || (typeof v === "string" && !v.trim()) ? "—" : String(v);
const time = (v: string | null | undefined) => (v ? dateTimeMs(v) : "—");

/** API status names for a state worked out on the page */
const STATUS_NAME = {
  sent: "SENT",
  slow: "SLOW",
  failed: "FAILED",
  notSent: "PENDING",
} as const;

const state = computed(() => (props.row ? sendState(props.row) : "notSent"));
const delay = computed(() => (props.row ? sendDelay(props.row) : null));

const subtitle = computed(() => {
  const r = props.row;
  if (!r) return "";
  return [
    r.serialNo,
    r.plateNo,
    r.derivedId != null ? `derivedId ${r.derivedId}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
});

const details = computed(() => {
  const r = props.row;
  if (!r) return [];
  return [
    { label: "typeLocation", value: dash(r.typeLocation) },
    { label: t("proxyHistory.detail.driver"), value: dash(driverOf(r)) },
    { label: "recordTime", value: time(r.recordTime) },
    { label: "receiveTime", value: time(r.receiveTime) },
    { label: "sentTime", value: time(r.sentTime) },
    { label: "sentStatus", value: dash(r.sentStatus) },
    { label: "status", value: dash(r.status ?? STATUS_NAME[state.value]) },
    {
      label: "delaySec",
      value: delay.value == null ? "—" : String(Math.round(delay.value * 1000) / 1000),
    },
    { label: "tl_Id", value: dash(r.tl_Id) },
    { label: "CreatedAt", value: time(r.CreatedAt) },
  ].map((d) => ({ ...d, mono: true }));
});

/** Pretty-printed JSON; a string that is not JSON is shown as is */
function pretty(v: unknown) {
  if (v == null || v === "") return "—";
  let j = v;
  if (typeof j === "string") {
    try {
      j = JSON.parse(j);
    } catch {
      return j as string;
    }
  }
  return typeof j === "object" ? JSON.stringify(j, null, 2) : String(j);
}
const locationJson = computed(() => pretty(props.row?.locationJson));
const reply = computed(() => pretty(props.row?.sentMsgReply));
</script>

<template>
  <SideSheet v-model="open">
    <template v-if="row" #title>
      <span class="font-mono">{{ row.proxyCode }} #{{ row.tmId }}</span>
      · {{ time(row.recordTime) }}
    </template>
    <template v-if="row" #subtitle>{{ subtitle }}</template>

    <template v-if="row">
      <div class="badges">
        <StatusBadge :tone="PROXY_SEND_TONE[state]">
          {{ t(`proxyHistory.state.${state}`) }}
        </StatusBadge>
        <StatusBadge :tone="delay != null && delay > PROXY_SLOW_SEC ? 'warning' : 'neutral'">
          {{ t("proxyHistory.col.delay") }}
          {{ delay == null ? "—" : durationText(delay) }}
        </StatusBadge>
      </div>

      <DetailList :items="details" :label-width="150" class="details" />

      <section>
        <h3 class="block-title">{{ t("proxyHistory.detail.locationJson") }}</h3>
        <pre class="json font-mono">{{ locationJson }}</pre>
      </section>

      <section>
        <h3 class="block-title">{{ t("proxyHistory.detail.reply") }}</h3>
        <pre class="json font-mono">{{ reply }}</pre>
      </section>
    </template>
  </SideSheet>
</template>

<style scoped>
.badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-2);
}
.details :deep(dd.font-mono) {
  font-size: var(--gw-font-size-xs);
}
.block-title {
  margin: 0 0 6px;
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
}
.json {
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
