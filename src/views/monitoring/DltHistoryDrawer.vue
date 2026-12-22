<script setup lang="ts">
import dayjs from "dayjs";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { DLTHistoryResponse } from "@/api";
import DetailList from "@/components/ui/DetailList.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { orDash } from "@/utils/format";
import { dateTimeMs } from "./lastStatus";
import { DLT_STATUS, dltStatus } from "./dlt";

const props = defineProps<{ row?: DLTHistoryResponse }>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();

const status = computed(() => dltStatus(props.row?.sentStatus));

/** Status badge: "Sent · 2026-11-11 10:50:35.391" */
const statusText = computed(() => {
  const r = props.row;
  if (!r) return "";
  const label =
    status.value === "other"
      ? String(r.sentStatus)
      : t(`dltHistory.status.${status.value}`);
  return r.sentTime ? `${label} · ${dateTimeMs(r.sentTime)}` : label;
});

const subtitle = computed(() => {
  const r = props.row;
  if (!r) return "";
  return [
    r.serialNo,
    r.plateNo,
    r.categoryId,
    r.gpsModel,
    r.mId != null ? `mId ${r.mId}` : "",
    r.derivedId != null ? `derivedId ${r.derivedId}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
});

const hasPosition = computed(
  () => props.row?.lat != null && props.row?.lon != null,
);
const mapsUrl = computed(
  () => `https://www.google.com/maps?q=${props.row?.lat},${props.row?.lon}`,
);

/**
 * utcTs / recvUtcTs stay in UTC. A value with Z or an offset is shifted back
 * from local time; one without is already UTC wall time and is shown as is.
 */
function utcText(v: string | null | undefined) {
  if (!v) return "-";
  const d = dayjs(v);
  if (!d.isValid()) return v;
  const zoned = /(Z|[+-]\d{2}:?\d{2})$/i.test(v.trim());
  return (zoned ? d.subtract(d.utcOffset(), "minute") : d).format(
    "YYYY-MM-DD HH:mm:ss.SSS",
  );
}

/** Values joined with " / ", each one "-" when empty */
const join = (...v: unknown[]) => v.map((x) => orDash(x)).join(" / ");

const details = computed(() => {
  const r = props.row;
  if (!r) return [];
  // Monospace values, except license and speed (as in the design)
  return [
    { label: t("dltHistory.detail.sentTime"), value: dateTimeMs(r.sentTime) },
    { label: "sentStatus", value: orDash(r.sentStatus) },
    { label: "receiveTime", value: dateTimeMs(r.receiveTime) },
    {
      label: "utcTs / recvUtcTs",
      value: `${utcText(r.utcTs)} / ${utcText(r.recvUtcTs)}`,
    },
    { label: "typeLocation", value: orDash(r.typeLocation) },
    { label: "unitId", value: orDash(r.unitId) },
    { label: "driverId", value: orDash(r.driverId) },
    { label: "license", value: orDash(r.license), mono: false },
    {
      label: "lat, lon, alt",
      value: [r.lat, r.lon, r.alt].map((x) => orDash(x)).join(", "),
    },
    {
      label: "speed / maxSpeed",
      value: `${join(r.speed, r.maxSpeed)} km/h`,
      mono: false,
    },
    { label: "course", value: orDash(r.course) },
    { label: "engine / fix", value: join(r.engineStatus, r.fix) },
    { label: "hdop / numSats", value: join(r.hdop, r.numSats) },
    {
      label: "gsm cell / loc / rssi",
      value: join(r.gsmCell, r.gsmLoc, r.gsmRssi),
    },
    { label: "mileage", value: orDash(r.mileage) },
    {
      label: "extPower (status)",
      value: `${orDash(r.extPower)} (${orDash(r.extPowerStatus)})`,
    },
    {
      label: "acc / dec / overSpeed",
      value: join(r.highAccCount, r.highDecCount, r.overSpeedCount),
    },
    { label: "jammer", value: orDash(r.jammer) },
    { label: "tmId / proxy", value: join(r.tmId, r.proxyCode) },
    { label: "createdAt", value: dateTimeMs(r.createdAt) },
  ].map((d) => ({ mono: true, ...d }));
});
</script>


<template>
  <SideSheet v-model="open">
    <template v-if="row" #title>{{ dateTimeMs(row.recordTime) }}</template>
    <template v-if="row" #subtitle>{{ subtitle }}</template>

    <template v-if="row">
      <div class="status">
        <StatusBadge :tone="DLT_STATUS[status]">{{ statusText }}</StatusBadge>
      </div>
      <DetailList :items="details" :label-width="150" class="details" />
      <a v-if="hasPosition" :href="mapsUrl" target="_blank" rel="noopener" class="map-link">
        {{ t("dltHistory.detail.openMap") }} ↗
      </a>
    </template>
  </SideSheet>
</template>

<style scoped>
.status {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-2);
}
/* Monospace values are 13px in the design */
.details :deep(dd.font-mono) {
  font-size: var(--gw-font-size-xs);
}
.map-link {
  font-size: var(--gw-font-size-sm);
}
</style>
