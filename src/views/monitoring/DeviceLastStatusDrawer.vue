<script setup lang="ts">
import dayjs from "dayjs";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  type DeviceLastStatusResponse,
  type DeviceTransMonitorResponse,
} from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import DetailList from "@/components/ui/DetailList.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { formatDateTime, orDash } from "@/utils/format";
import {
  agoText,
  dateTimeMs,
  diffText,
  durationText,
  secondsSince,
  STATUS_TONE,
  SWIPE_IN,
  timeMs,
} from "./lastStatus";

type DestState = "SENT" | "STALE" | "FAILED";

const props = defineProps<{
  device?: DeviceLastStatusResponse;
  /** Lag above this (seconds) counts as "stale" */
  staleSec: number;
  /** Current time (ms), ticks so the "x ago" texts stay fresh */
  now: number;
  /** Changes on every page reload; the destinations are reloaded with it */
  loadedAt: string;
}>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();
const { loading, error, run } = useLoader();
const info = ref<DeviceTransMonitorResponse>();
/** The destinations of the current device have been asked for at least once */
const loaded = ref(false);

async function loadDestinations() {
  const serial = props.device?.serialNo;
  if (!open.value || !serial) return;
  const res = await run(() => deviceApi.transmission([serial]));
  // Ignore a late answer for a device that is no longer shown
  if (serial !== props.device?.serialNo) return;
  info.value = res?.devices?.find((d) => d.serialNo === serial);
  loaded.value = true;
}
watch(
  () => [open.value, props.device?.serialNo, props.loadedAt],
  (now, before) => {
    // A different device: drop the old rows so they never show under the new one
    if (now[1] !== before?.[1]) {
      info.value = undefined;
      loaded.value = false;
    }
    loadDestinations();
  },
  { immediate: true },
);

const STATE_TONE: Record<DestState, BadgeTone> = {
  SENT: "success",
  STALE: "danger",
  FAILED: "danger",
};

// Lag = device recordTime − the recordTime last sent to that destination.
// Event destinations only get data when an event happens, so they never lag.
const destinations = computed(() => {
  const deviceAt = dayjs(props.device?.recordTime);
  return (info.value?.proxy ?? []).map((p) => {
    const isEvent = p.typeLocation?.toLowerCase() === "event";
    const sentAt = dayjs(p.recordTime);
    const lagSec =
      !isEvent && deviceAt.isValid() && sentAt.isValid()
        ? Math.max(0, deviceAt.diff(sentAt, "second"))
        : null;
    const stale = lagSec != null && lagSec > props.staleSec;
    const ok =
      p.sentStatus === 1 || (p.sentStatus >= 200 && p.sentStatus < 300);
    const state: DestState =
      p.sentStatus != null && !ok ? "FAILED" : stale ? "STALE" : "SENT";
    return {
      ...p,
      isEvent,
      lagSec,
      stale,
      sentAgo: secondsSince(p.sentTime, props.now),
      state,
    };
  });
});
const sentCount = computed(
  () => destinations.value.filter((d) => d.state === "SENT").length,
);
const problemCount = computed(
  () => destinations.value.length - sentCount.value,
);
const noDestinations = computed(
  () => loaded.value && !error.value && !destinations.value.length,
);

const swipeText = computed(() => {
  const d = props.device;
  if (!d?.swipeTime) return "-";
  const kind = t(
    d.swipeType === SWIPE_IN ? "lastStatus.swipe.in" : "lastStatus.swipe.out",
  );
  return `${kind} · ${formatDateTime(d.swipeTime)} (swipeType ${d.swipeType})`;
});

const subtitle = computed(() => {
  const d = props.device;
  if (!d) return "";
  return [
    [orDash(d.plateNo), d.provinceName].filter(Boolean).join(" "),
    d.categoryId,
    d.gpsModelName,
    d.mId != null ? `mId ${d.mId}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
});

const statusText = computed(() => {
  const d = props.device;
  if (!d) return "";
  const label = t(`lastStatus.status.${d.status}`);
  const sec = secondsSince(d.recordTime, props.now);
  return d.status === "NEVER" || sec == null
    ? label
    : `${label} · ${agoText(sec)}`;
});

// Gateway recordTime against the same device in MI / Provider
const compareRows = computed(() => {
  const d = props.device;
  if (!d) return [];
  return [
    { system: "GPS Gateway", time: d.recordTime, diff: undefined },
    { system: "MI", time: d.recordTimeMI, diff: d.diffMISec },
    { system: "Provider", time: d.recordTimeProvider, diff: d.diffProviderSec },
  ];
});
const off = (v: number | null | undefined) =>
  v != null && Math.abs(v) > props.staleSec;
// + = gateway behind (danger), - = other system older (warning)
const diffTone = (v: number) => (v > 0 ? "danger" : "warning");

/** driveInfo is JSON text; show it on one wrapping line */
function prettyJson(v: string | null | undefined) {
  if (!v) return "-";
  try {
    return JSON.stringify(JSON.parse(v), null, 1).replace(/\n\s*/g, " ");
  } catch {
    return v;
  }
}

const hasPosition = computed(
  () => props.device?.latitude != null && props.device?.longitude != null,
);
const mapsUrl = computed(
  () =>
    `https://www.google.com/maps?q=${props.device?.latitude},${props.device?.longitude}`,
);

const details = computed(() => {
  const d = props.device;
  if (!d) return [];
  return [
    { label: t("col.customer"), value: orDash(d.customerName) },
    { label: t("lastStatus.detail.phone"), value: orDash(d.phoneNo) },
    { label: "deviceId", value: orDash(d.deviceId), mono: true },
    {
      label: t("lastStatus.detail.receiveTime"),
      value: orDash(formatDateTime(d.receiveTime)),
      mono: true,
    },
    {
      label: t("lastStatus.detail.generateTime"),
      value: orDash(formatDateTime(d.generateTime)),
      mono: true,
    },
    {
      label: t("lastStatus.detail.engineOffTime"),
      value: d.engineOffTime ? formatDateTime(d.engineOffTime) : "—",
      mono: true,
    },
    {
      label: t("lastStatus.detail.position"),
      value: hasPosition.value ? `${d.latitude}, ${d.longitude}` : "-",
      mono: true,
    },
    { label: t("lastStatus.col.swipe"), value: swipeText.value },
    {
      label: t("lastStatus.detail.driveInfo"),
      value: prettyJson(d.driveInfo),
      mono: true,
    },
    {
      label: t("lastStatus.detail.eventTime"),
      value: orDash(formatDateTime(d.eventTime)),
      mono: true,
    },
    { label: "recordNo", value: orDash(d.recordNo), mono: true },
    {
      label: "updatedAt",
      value: orDash(formatDateTime(d.updatedAt)),
      mono: true,
    },
  ];
});
</script>

<template>
  <SideSheet v-model="open">
    <template v-if="device" #title>
      <span class="font-mono">{{ device.serialNo }}</span>
    </template>
    <template v-if="device" #subtitle>{{ subtitle }}</template>

    <template v-if="device">
      <div class="badges">
        <StatusBadge :tone="STATUS_TONE[device.status]">{{ statusText }}</StatusBadge>
        <StatusBadge v-if="device.status !== 'NEVER'" :tone="device.engineStatus ? 'success' : 'neutral'">
          {{
            t("lastStatus.detail.engine", {
              state: t(device.engineStatus ? "lastStatus.engine.on" : "lastStatus.engine.off"),
            })
          }}
        </StatusBadge>
      </div>

      <div>
        <div class="block-title">{{ t("lastStatus.detail.compare") }}</div>
        <div class="mini-wrap">
          <table class="mini">
            <thead>
              <tr>
                <th>{{ t("lastStatus.detail.system") }}</th>
                <th>recordTime</th>
                <th>{{ t("lastStatus.detail.diffFromGateway") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in compareRows" :key="r.system">
                <td class="nowrap">{{ r.system }}</td>
                <td class="font-mono mono-sm nowrap">{{ orDash(dateTimeMs(r.time)) }}</td>
                <td class="font-mono mono-sm nowrap">
                  <span v-if="r.diff === undefined" class="muted">{{ t("lastStatus.detail.reference") }}</span>
                  <StatusBadge v-else-if="off(r.diff)" :tone="diffTone(r.diff!)" class="font-mono">
                    {{ diffText(r.diff) }}
                  </StatusBadge>
                  <span v-else :class="r.diff == null ? 'none' : 'ok'">{{ diffText(r.diff) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <section class="tx" aria-labelledby="ls-tx-title">
        <div class="tx__head">
          <h3 id="ls-tx-title" class="tx__title">{{ t("lastStatus.detail.destinations") }}</h3>
          <BaseButton size="xs" :loading="loading" @click="loadDestinations">
            {{ t("lastStatus.reload") }}
          </BaseButton>
        </div>

        <div v-if="loading && !destinations.length" class="tx__loading" role="status">
          {{ t("lastStatus.detail.txLoading") }}
        </div>
        <NoticeBox v-if="error" tone="danger">
          {{ t("lastStatus.detail.txError") }}
          <span class="error-detail font-mono">{{ error }}</span>
        </NoticeBox>

        <template v-if="destinations.length">
          <div class="badges badges--tight">
            <StatusBadge :tone="problemCount ? 'neutral' : 'success'">
              {{ t("lastStatus.detail.sentOf", { n: sentCount, total: destinations.length }) }}
            </StatusBadge>
            <StatusBadge v-if="problemCount" tone="danger">
              {{ t("lastStatus.detail.problems", { n: problemCount }) }}
            </StatusBadge>
          </div>

          <div class="mini-wrap">
            <table class="mini mini--sm">
              <thead>
                <tr>
                  <th>{{ t("lastStatus.detail.destination") }}</th>
                  <th>{{ t("lastStatus.detail.lastSent") }}</th>
                  <th>{{ t("lastStatus.detail.lag") }}</th>
                  <th>{{ t("col.status") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="d in destinations" :key="`${d.proxyCode}-${d.tmId}`">
                  <td class="nowrap">
                    <span class="font-mono">{{ d.proxyCode }} #{{ d.tmId }}</span>
                    <span v-if="d.typeLocation" class="cell-sub">{{ d.typeLocation }}</span>
                  </td>
                  <td class="font-mono nowrap">
                    {{ timeMs(d.sentTime) }}
                    <span v-if="d.sentAgo != null" class="cell-sub">{{ agoText(d.sentAgo) }}</span>
                  </td>
                  <td class="nowrap">
                    <StatusBadge v-if="d.stale" tone="danger">{{ durationText(d.lagSec) }}</StatusBadge>
                    <span v-else-if="d.isEvent" class="lag-note">{{ t("lastStatus.detail.byEvent") }}</span>
                    <span v-else class="lag-note" :class="{ ok: d.lagSec != null }">
                      {{ d.lagSec == null ? "-" : t("lastStatus.detail.noLag") }}
                    </span>
                  </td>
                  <td>
                    <StatusBadge :tone="STATE_TONE[d.state]">
                      {{ t(`lastStatus.detail.state.${d.state}`) }}
                    </StatusBadge>
                    <span v-if="d.state === 'FAILED' && d.sentMsgReply" class="cell-sub font-mono reply">
                      {{ d.sentMsgReply }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <div v-if="noDestinations" class="tx__none">
          {{ t("lastStatus.detail.noDestinations") }} ·
          <router-link
            :to="{ name: 'proxy-assign-destination', query: { serial: device.serialNo } }"
            @click="open = false"
          >
            {{ t("lastStatus.detail.toAssign") }} →
          </router-link>
        </div>
      </section>

      <DetailList :items="details" :label-width="150" />

      <div class="links">
        <a v-if="hasPosition" :href="mapsUrl" target="_blank" rel="noopener">
          {{ t("lastStatus.detail.openMap") }} ↗
        </a>
        <router-link :to="{ name: 'device-data-transmission', query: { serial: device.serialNo } }">
          {{ t("lastStatus.detail.toTransmission") }} →
        </router-link>
        <router-link :to="{ name: 'dlt-history', query: { mId: String(device.mId) } }">
          {{ t("lastStatus.detail.toDltHistory") }} →
        </router-link>
      </div>
    </template>
  </SideSheet>
</template>

<style scoped>
.badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-2);
}
.badges--tight {
  gap: 6px;
}
.block-title {
  margin-bottom: 6px;
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
}
.mini-wrap {
  overflow-x: auto;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
}
.mini {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--gw-font-size-sm);
}
.mini--sm {
  font-size: var(--gw-font-size-xs);
}
.mini th {
  padding: 10px var(--gw-space-3);
  border-bottom: 1px solid var(--gw-border);
  background: var(--gw-surface-muted);
  color: var(--gw-text-3);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}
.mini td {
  padding: 10px var(--gw-space-3);
  border-bottom: 1px solid var(--gw-border-row);
  vertical-align: top;
}
.mini tbody tr:last-child td {
  border-bottom: 0;
}
.mono-sm {
  font-size: var(--gw-font-size-xs);
}
.nowrap {
  white-space: nowrap;
}
.muted {
  color: var(--gw-text-3);
}
.none {
  color: var(--gw-disabled);
}
.ok {
  color: var(--gw-badge-success-fg);
}
.cell-sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.reply {
  margin-top: 2px;
  white-space: pre-wrap;
  word-break: break-all;
}
.lag-note {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.lag-note.ok {
  color: var(--gw-badge-success-fg);
}
.tx {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
}
.tx__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
}
.tx__title {
  margin: 0;
  font-size: var(--gw-font-size-sm);
  font-weight: 600;
}
.tx__loading {
  padding: var(--gw-space-3);
  border: 1px dashed var(--gw-input-border);
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.error-detail {
  font-size: var(--gw-font-size-2xs);
}
.tx__none {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-3);
  font-size: var(--gw-font-size-sm);
}
</style>
