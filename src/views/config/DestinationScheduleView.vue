<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { configApi, type ConfigList, type ConfigScheduleItem } from "@/api";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { orDash } from "@/utils/format";
import ConfigListPage from "./ConfigListPage.vue";
import type { ConfigField } from "./configForm";

/**
 * System Configuration / DestinationSchedule (CfgSchedule.dc.html): only IntervalSec and Status can be
 * edited; a line whose Destination is off can't be ACTIVE. No config, so no reset button.
 */
const { t } = useI18n();
const data = ref<ConfigList<ConfigScheduleItem, "ALL" | "ACTIVE" | "INACTIVE">>({ items: [] });
const { loading, error, run } = useLoader();
const load = async () => {
  data.value = (await run(configApi.schedules.list)) ?? data.value;
};
onMounted(load);

const segment = ref("ALL");
const segments = computed(() => [
  { value: "ALL", label: t("cfg.seg.all") },
  { value: "ACTIVE", label: "ACTIVE" },
  { value: "INACTIVE", label: "INACTIVE" },
]);
const has = (v: string | null, q: string) => (v ?? "").toLowerCase().includes(q);
const match = (r: ConfigScheduleItem, s: string, q: string) =>
  (s === "ALL" || r.status === s) && (!q || has(r.proxyCode, q) || has(r.tmType, q));

const headers = computed(() => [
  { title: t("cfgSchedule.col.tmId"), key: "tmId" },
  { title: t("cfgSchedule.col.proxy"), key: "proxyCode" },
  { title: t("cfgSchedule.col.interval"), key: "intervalSec" },
  { title: t("cfgSchedule.col.status"), key: "status" },
  { title: t("cfgSchedule.col.lastRunAt"), key: "lastRunAt" },
  { title: t("cfgSchedule.col.nextRunAt"), key: "nextRunAt" },
]);

/** tmType · description · "Destination ปิดอยู่" under the proxy */
const subLine = (r: ConfigScheduleItem) =>
  [r.tmType, r.description, r.destinationDeleted ? t("cfgSchedule.destOff") : ""].filter(Boolean).join(" · ") || "-";

const ro = (key: keyof ConfigScheduleItem, label: string): ConfigField<ConfigScheduleItem> => ({ key, label, kind: "ro" });

const fieldsOf = (): ConfigField<ConfigScheduleItem>[] => [
  ro("tmId", "tmId"),
  ro("proxyCode", "proxyCode"),
  ro("tmType", t("cfgSchedule.field.tmType")),
  ro("description", t("cfgSchedule.field.description")),
  {
    key: "destinationDeleted",
    label: t("cfgSchedule.field.destination"),
    kind: "view",
    show: (r) => (r.destinationDeleted ? t("cfgSchedule.field.destOffView") : t("cfgSchedule.field.destOnView")),
  },
  ro("lastRunAt", t("cfgSchedule.field.lastRunAt")),
  ro("nextRunAt", t("cfgSchedule.field.nextRunAt")),
  ro("updatedAt", t("cfgSchedule.field.updatedAt")),
  {
    key: "intervalSec",
    label: t("cfgSchedule.field.interval"),
    kind: "number",
    min: 15,
    max: 300,
    hint: t("cfgSchedule.field.intervalHint"),
  },
  {
    key: "status",
    label: t("cfgSchedule.field.status"),
    kind: "select",
    options: ["ACTIVE", "INACTIVE"],
    warn: (r, v) =>
      v === "ACTIVE" && r.destinationDeleted
        ? t("cfgSchedule.field.warnDestOff", { id: r.tmId })
        : v === "INACTIVE" && r.status === "ACTIVE"
          ? t("cfgSchedule.field.warnInactive")
          : "",
    validate: (r, v) => (v === "ACTIVE" && r.destinationDeleted ? t("cfgSchedule.field.errDestOff", { id: r.tmId }) : null),
  },
];

const lineName = (r: ConfigScheduleItem) => `${r.proxyCode || "-"} · ${r.tmType || "-"}`;
const save = async (r: ConfigScheduleItem, patch: Record<string, unknown>) =>
  (await configApi.schedules.patch(r.tmId, patch)).fields ?? [];
</script>

<template>
  <ConfigListPage
    v-model:segment="segment"
    :subtitle="t('cfgSchedule.subtitle')"
    :api="t('cfgSchedule.api')"
    :segments="segments"
    :summary="data.summary"
    :search-placeholder="t('cfgSchedule.searchPlaceholder')"
    :match="match"
    :dim="(r) => r.status !== 'ACTIVE'"
    :headers="headers"
    :items="data.items"
    item-value="tmId"
    :loading="loading"
    :error="error"
    :min-width="960"
    prefix="CONFIG_SCHEDULE"
    :title-of="lineName"
    :sub-of="(r) => `PATCH /config/destination-schedules/${r.tmId}`"
    :fields-of="fieldsOf"
    :save="save"
    @reload="load"
  >
    <template #item.tmId="{ item }"><span class="font-mono">{{ item.tmId }}</span></template>
    <template #item.proxyCode="{ item }">
      <div class="strong">{{ orDash(item.proxyCode) }}</div>
      <div class="sub">{{ subLine(item) }}</div>
    </template>
    <template #item.intervalSec="{ item }">
      <span class="interval">{{ t("cfgSchedule.sec", { n: item.intervalSec }) }}</span>
    </template>
    <template #item.status="{ item }">
      <StatusBadge :tone="item.status === 'ACTIVE' ? 'success' : 'neutral'">{{ item.status }}</StatusBadge>
    </template>
    <template #item.lastRunAt="{ item }"><span class="when">{{ orDash(item.lastRunAt) }}</span></template>
    <template #item.nextRunAt="{ item }"><span class="when">{{ orDash(item.nextRunAt) }}</span></template>
  </ConfigListPage>
</template>

<style scoped>
.strong {
  font-weight: 700;
}
.sub {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.interval {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.when {
  white-space: nowrap;
  color: var(--gw-text-2);
  font-variant-numeric: tabular-nums;
}
</style>
