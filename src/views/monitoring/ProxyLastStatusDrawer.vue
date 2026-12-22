<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  type DeviceTransMonitorResponse,
  type ProxyLastResponse,
  type ProxyLastState,
  type ProxyLastStatus,
} from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import DetailList from "@/components/ui/DetailList.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { orDash } from "@/utils/format";
import { agoText, dateTimeMs, durationText, proxyLineState, secondsSince, timeMs } from "./lastStatus";

type Row = ProxyLastStatus & {
  state: ProxyLastState;
  lag: number | null;
  isEvent: boolean;
};

const STATE_TONE: Record<ProxyLastState, BadgeTone> = {
  SENT: "success",
  PENDING: "warning",
  LAG: "danger",
  FAILED: "danger",
  NEVER: "neutral",
};

const props = defineProps<{
  row?: Row;
  /** Lag at or above this (minutes) counts as LAG */
  lagMin: number;
  /** Current time (ms), ticks so the "x ago" texts stay fresh */
  now: number;
  /** Changes on every page reload; the other lines are reloaded with it */
  loadedAt: string;
}>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();
const { loading, error, run } = useLoader();
const info = ref<DeviceTransMonitorResponse>();
/** The other lines of the shown device have been loaded at least once */
const loaded = ref(false);

// Other lines of the same device: POST /device/transmission/monitoring
async function loadLines() {
  const serial = props.row?.serialNo;
  if (!open.value || !serial) return;
  const res = await run(() => deviceApi.transmission([serial]));
  // Ignore a late answer for a device that is no longer shown
  if (serial !== props.row?.serialNo) return;
  info.value = res?.devices?.find((d) => d.serialNo === serial);
  if (res) loaded.value = true;
}
watch(
  () => [open.value, props.row?.serialNo, props.loadedAt],
  (now, before) => {
    // A different device: drop the old rows so they never show under the new one
    if (now[1] !== before?.[1]) {
      info.value = undefined;
      loaded.value = false;
    }
    loadLines();
  },
  { immediate: true },
);

const lines = computed(() =>
  [...(info.value?.proxy ?? [])]
    .sort((a, b) => a.proxyCode.localeCompare(b.proxyCode) || a.tmId - b.tmId)
    .map((p) => ({
      ...p,
      ...proxyLineState(p as ProxyLastResponse, props.lagMin),
      current: p.tmId === props.row?.tmId,
      sentAgo: secondsSince(p.sentTime, props.now),
    })),
);

const subtitle = computed(() => {
  const r = props.row;
  if (!r) return "";
  return [
    [orDash(r.plateNo), r.provinceName].filter(Boolean).join(" "),
    r.gpsModelName,
    r.mId != null ? `mId ${r.mId}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
});

/** Latest data of the device (from the other-lines call): time + age */
const deviceRecord = computed(() => {
  const at = info.value?.recordTime;
  if (!at) return undefined;
  const sec = secondsSince(at, props.now);
  return { at: dateTimeMs(at), ago: sec == null ? "" : agoText(sec) };
});
const deviceRecordText = computed(() => {
  const d = deviceRecord.value;
  if (!d) return "-";
  return d.ago ? `${d.at} · ${d.ago}` : d.at;
});

/** Text of the "never sent" note; the "no data at all" text only once the device lookup answered */
const neverText = computed(() => {
  const d = deviceRecord.value;
  if (d) return t("proxyLastStatus.detail.neverDevice", { at: d.at, ago: d.ago });
  return loaded.value ? t("proxyLastStatus.detail.neverNoData") : "";
});

const details = computed(() => {
  const r = props.row;
  if (!r) return [];
  return [
    {
      label: t("proxyLastStatus.detail.line"),
      value: r.typeLocation ? `${r.proxyCode} #${r.tmId} (${r.typeLocation})` : `${r.proxyCode} #${r.tmId}`,
    },
    { label: t("proxyLastStatus.detail.lineRecordTime"), value: dateTimeMs(r.recordTime), mono: true },
    { label: t("proxyLastStatus.detail.deviceRecordTime"), value: deviceRecordText.value, mono: true },
    { label: "lagSec", value: orDash(r.lagSec), mono: true },
    { label: "status", value: orDash(r.status), mono: true },
    { label: t("proxyLastStatus.detail.sentTime"), value: dateTimeMs(r.sentTime), mono: true },
    { label: "sentStatus", value: orDash(r.sentStatus), mono: true },
    { label: "derivedId", value: orDash(r.derivedId), mono: true },
    { label: "tlId", value: orDash(r.tlId), mono: true },
    { label: "deviceId", value: orDash(r.deviceId), mono: true },
    { label: "createdAt", value: dateTimeMs(r.createdAt), mono: true },
    { label: "updatedAt", value: dateTimeMs(r.updatedAt), mono: true },
  ];
});

/** sentMsgReply is usually JSON text; indent it when it parses */
const reply = computed(() => {
  const v = props.row?.sentMsgReply;
  if (!v?.trim()) return "";
  try {
    return JSON.stringify(JSON.parse(v), null, 2);
  } catch {
    return v;
  }
});
</script>

<template>
  <SideSheet v-model="open">
    <template v-if="row" #title>
      <span class="font-mono">{{ row.serialNo }}</span> →
      <span class="font-mono">{{ row.proxyCode }} #{{ row.tmId }}</span>
    </template>
    <template v-if="row" #subtitle>
      <StatusBadge v-if="row.categoryId" :tone="row.categoryId === 'FEL' ? 'primary' : 'purple'" class="font-mono">
        {{ row.categoryId }}
      </StatusBadge>
      <span>{{ subtitle }}</span>
    </template>

    <template v-if="row">
      <div class="badges">
        <StatusBadge :tone="STATE_TONE[row.state]">{{ t(`proxyLastStatus.status.${row.state}`) }}</StatusBadge>
        <StatusBadge v-if="row.isEvent">{{ t("proxyLastStatus.byEvent") }}</StatusBadge>
        <StatusBadge v-else-if="row.lag" :tone="row.state === 'LAG' ? 'danger' : 'warning'">
          {{ durationText(row.lag) }}
        </StatusBadge>
        <StatusBadge v-else-if="row.lag === 0">{{ t("proxyLastStatus.noLag") }}</StatusBadge>
      </div>

      <NoticeBox v-if="row.state === 'NEVER'" tone="neutral" :title="t('proxyLastStatus.detail.neverTitle')" class="never">
        <span v-if="neverText">{{ neverText }}</span>
      </NoticeBox>

      <DetailList :items="details" :label-width="150" />

      <section v-if="reply">
        <div class="block-title">{{ t("proxyLastStatus.detail.reply") }}</div>
        <pre class="reply font-mono">{{ reply }}</pre>
      </section>

      <section class="lines" aria-labelledby="pl-lines-title">
        <div class="lines__head">
          <h3 id="pl-lines-title" class="lines__title">{{ t("proxyLastStatus.detail.otherLines") }}</h3>
          <BaseButton size="xs" :loading="loading" @click="loadLines">
            {{ t("proxyLastStatus.detail.reload") }}
          </BaseButton>
        </div>

        <div v-if="loading && !lines.length" class="lines__loading" role="status">
          {{ t("proxyLastStatus.detail.loading") }}
        </div>
        <NoticeBox v-else-if="error" tone="danger" class="lines__error">
          {{ t("proxyLastStatus.detail.loadError", { error }) }}
        </NoticeBox>

        <div v-if="lines.length || (!loading && !error)" class="lines__box">
          <table class="lines__table">
            <thead>
              <tr>
                <th>{{ t("proxyLastStatus.detail.destination") }}</th>
                <th>{{ t("proxyLastStatus.col.sentTime") }}</th>
                <th>{{ t("proxyLastStatus.col.lag") }}</th>
                <th>{{ t("col.status") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!lines.length">
                <td colspan="4" class="lines__empty">{{ t("proxyLastStatus.detail.noLines") }}</td>
              </tr>
              <tr v-for="l in lines" :key="`${l.proxyCode}-${l.tmId}`" :class="{ 'is-current': l.current }">
                <td class="nowrap">
                  <span class="font-mono">{{ l.proxyCode }} #{{ l.tmId }}</span>
                  <span class="cell-sub">
                    {{ [l.typeLocation, l.current ? t("proxyLastStatus.detail.current") : ""].filter(Boolean).join(" · ") }}
                  </span>
                </td>
                <td class="nowrap font-mono">
                  {{ timeMs(l.sentTime) }}
                  <span v-if="l.sentAgo != null" class="cell-sub">{{ agoText(l.sentAgo) }}</span>
                </td>
                <td class="nowrap">
                  <span v-if="l.isEvent" class="lag-note">{{ t("proxyLastStatus.byEvent") }}</span>
                  <StatusBadge v-else-if="l.lag" :tone="l.state === 'LAG' ? 'danger' : 'warning'">
                    {{ durationText(l.lag) }}
                  </StatusBadge>
                  <span v-else-if="l.lag === 0" class="lag-note lag-note--ok">{{ t("proxyLastStatus.noLag") }}</span>
                  <span v-else class="faint">—</span>
                </td>
                <td>
                  <StatusBadge :tone="STATE_TONE[l.state]">{{ t(`proxyLastStatus.status.${l.state}`) }}</StatusBadge>
                  <div v-if="l.state === 'FAILED' && l.sentMsgReply" class="font-mono fail-reply">
                    {{ l.sentMsgReply }}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="links">
        <router-link :to="{ name: 'proxy-history', query: { mId: String(row.mId), tmId: String(row.tmId) } }">
          {{ t("proxyLastStatus.detail.toHistory") }} →
        </router-link>
        <router-link :to="{ name: 'proxy-assign-destination', query: { serial: row.serialNo } }">
          {{ t("proxyLastStatus.detail.toAssign") }} →
        </router-link>
      </div>

      <p class="gw-footnote">{{ t("proxyLastStatus.detail.footnote") }}</p>
    </template>
  </SideSheet>
</template>

<style scoped>
.badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-2);
}
div.never {
  color: var(--gw-text);
  border-radius: var(--gw-radius-control);
}
.never span {
  color: var(--gw-text-2);
}
.block-title {
  margin-bottom: 6px;
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
}
.reply {
  margin: 0;
  padding: var(--gw-space-3);
  background: var(--gw-surface-muted);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-2xs);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
.lines {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
}
.lines__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
}
.lines__title {
  margin: 0;
  font-size: var(--gw-font-size-sm);
  font-weight: 600;
}
.lines__loading {
  padding: var(--gw-space-3);
  border: 1px dashed var(--gw-input-border);
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.lines .lines__error {
  padding: var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-xs);
}
.lines__box {
  overflow-x: auto;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
}
.lines__table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--gw-font-size-xs);
}
.lines__table th {
  padding: 10px var(--gw-space-3);
  border-bottom: 1px solid var(--gw-border);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  color: var(--gw-text-3);
  text-align: left;
  white-space: nowrap;
}
.lines__table td {
  padding: 10px var(--gw-space-3);
  border-bottom: 1px solid var(--gw-border-row);
  vertical-align: top;
}
.lines__table tbody tr:last-child td {
  border-bottom: 0;
}
.lines__table tr.is-current td {
  background: var(--gw-selected-row);
}
.lines__empty {
  text-align: center;
  color: var(--gw-text-3);
}
.cell-sub {
  display: block;
  font-family: var(--gw-font-sans);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.nowrap {
  white-space: nowrap;
}
.faint {
  color: var(--gw-disabled);
}
.lag-note {
  color: var(--gw-text-3);
}
.lag-note--ok {
  color: var(--gw-badge-success-fg);
}
.fail-reply {
  margin-top: var(--gw-space-1);
  font-size: var(--gw-font-size-2xs);
  white-space: pre-wrap;
  word-break: break-all;
}
.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-3);
  font-size: var(--gw-font-size-sm);
}
</style>
