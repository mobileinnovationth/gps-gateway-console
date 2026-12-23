<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { configApi, type ConfigDestinationItem, type ConfigList } from "@/api";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { orDash } from "@/utils/format";
import ConfigDiffCell from "./ConfigDiffCell.vue";
import ConfigListPage from "./ConfigListPage.vue";
import { configJsonField, defaultConfigField, isDefault, type ConfigField, type ConfigReset } from "./configForm";

/**
 * System Configuration / Destination (CfgDestination.dc.html): only config and deleted can be edited.
 * Switching a line off / on also moves its DestinationSchedule to INACTIVE / ACTIVE (the API does it).
 */
const { t } = useI18n();
const data = ref<ConfigList<ConfigDestinationItem, "ALL" | "ACTIVE" | "DELETED">>({ items: [] });
const { loading, error, run } = useLoader();
const load = async () => {
  data.value = (await run(configApi.destinations.list)) ?? data.value;
};
onMounted(load);

const segment = ref("ACTIVE");
const segments = computed(() => [
  { value: "ACTIVE", label: t("cfg.seg.active") },
  { value: "DELETED", label: t("cfg.seg.deleted") },
  { value: "ALL", label: t("cfg.seg.all") },
]);
const has = (v: string | null, q: string) => (v ?? "").toLowerCase().includes(q);
const match = (r: ConfigDestinationItem, s: string, q: string) =>
  (s === "ALL" || (s === "DELETED") === r.deleted) && (!q || has(r.proxyCode, q) || has(r.tmType, q) || has(r.url, q));

const headers = computed(() => [
  { title: t("cfgDest.col.tmId"), key: "tmId" },
  { title: t("cfgDest.col.proxy"), key: "proxyCode" },
  { title: t("cfgDest.col.url"), key: "url" },
  { title: t("cfgDest.col.method"), key: "method" },
  { title: t("cfgDest.col.devices"), key: "deviceCount", align: "end" as const },
  { title: t("cfgDest.col.config"), key: "config" },
  { title: t("cfgDest.col.lastSentAt"), key: "lastSentAt" },
  { title: t("cfgDest.col.status"), key: "deleted" },
]);

const lineName = (r: ConfigDestinationItem) => `${r.proxyCode || "-"} · ${r.tmType || "-"}`;
const ro = (key: keyof ConfigDestinationItem, label: string): ConfigField<ConfigDestinationItem> => ({ key, label, kind: "ro" });

const fieldsOf = (): ConfigField<ConfigDestinationItem>[] => [
  ro("tmId", "tmId"),
  ro("proxyCode", "proxyCode"),
  ro("tmType", "tmType"),
  ro("description", "description"),
  ro("connectionType", "connectionType"),
  ro("urlType", "urlType"),
  ro("url", "url"),
  ro("method", "method"),
  ro("deviceCount", t("cfgDest.field.deviceCount")),
  ro("lastTlId", t("cfgDest.field.lastTlId")),
  ro("lastSentAt", t("cfgDest.field.lastSentAt")),
  ro("createdAt", t("cfgDest.field.createdAt")),
  ro("updatedAt", t("cfgDest.field.updatedAt")),
  {
    key: "deleted",
    label: t("cfgDest.field.deleted"),
    kind: "bool",
    boolLabels: [t("cfg.deletedOptions.off"), t("cfg.deletedOptions.on")],
    warn: (r, v) =>
      v === "true" && !r.deleted
        ? t("cfgDest.field.warnOff", { name: lineName(r), count: (r.deviceCount || 0).toLocaleString() })
        : v === "false" && r.deleted
          ? t("cfgDest.field.warnOn")
          : "",
  },
  configJsonField<ConfigDestinationItem>(t, {
    label: t("cfgDest.field.config"),
    max: 500,
    rows: 8,
    hint: t("cfgDest.field.configHint"),
  }),
  defaultConfigField<ConfigDestinationItem>(t("cfgDest.field.defaultConfig")),
];

const resetOf = (r: ConfigDestinationItem): ConfigReset => ({
  id: t("cfgDest.resetId", { id: r.tmId }),
  url: `/config/destinations/${r.tmId}/reset`,
  audit: "DESTINATION_CONFIG_RESET",
  name: lineName(r),
  disabled: isDefault(r),
  run: () => configApi.destinations.reset(r.tmId),
});

const save = async (r: ConfigDestinationItem, patch: Record<string, unknown>) =>
  (await configApi.destinations.patch(r.tmId, patch)).fields ?? [];

/** The API lists "schedule.status" when the line's schedule really moved */
const savedExtra = (_: ConfigDestinationItem, fields: string[], patch: Record<string, unknown>) =>
  fields.includes("schedule.status") ? t("cfgDest.savedSchedule", { status: patch.deleted ? "INACTIVE" : "ACTIVE" }) : "";
</script>

<template>
  <ConfigListPage
    v-model:segment="segment"
    :subtitle="t('cfgDest.subtitle')"
    :api="t('cfgDest.api')"
    :segments="segments"
    :summary="data.summary"
    :search-placeholder="t('cfgDest.searchPlaceholder')"
    :match="match"
    :dim="(r) => r.deleted"
    :headers="headers"
    :items="data.items"
    item-value="tmId"
    :loading="loading"
    :error="error"
    :min-width="1280"
    prefix="CONFIG_DESTINATION"
    :title-of="lineName"
    :sub-of="(r) => `PATCH /config/destinations/${r.tmId}`"
    :fields-of="fieldsOf"
    :reset-of="resetOf"
    :save="save"
    :saved-extra="savedExtra"
    @reload="load"
  >
    <template #item.tmId="{ item }"><span class="font-mono">{{ item.tmId }}</span></template>
    <template #item.proxyCode="{ item }">
      <div class="strong">{{ orDash(item.proxyCode) }}</div>
      <div class="sub font-mono">{{ orDash(item.tmType) }}</div>
    </template>
    <template #item.url="{ item }">
      <div class="url font-mono" :title="item.url ?? undefined">{{ orDash(item.url) }}</div>
      <div v-if="item.description" class="sub">{{ item.description }}</div>
    </template>
    <template #item.method="{ item }"><span class="font-mono mono-sm">{{ orDash(item.method) }}</span></template>
    <template #item.deviceCount="{ item }"><span class="tabular">{{ (item.deviceCount || 0).toLocaleString() }}</span></template>
    <template #item.config="{ item }"><ConfigDiffCell :row="item" /></template>
    <template #item.lastSentAt="{ item }"><span class="when">{{ orDash(item.lastSentAt) }}</span></template>
    <template #item.deleted="{ item }">
      <StatusBadge :tone="item.deleted ? 'neutral' : 'success'">
        {{ item.deleted ? t("cfg.seg.deleted") : t("cfg.seg.active") }}
      </StatusBadge>
    </template>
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
.url {
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--gw-font-size-2xs);
}
.mono-sm {
  font-size: var(--gw-font-size-xs);
}
.tabular {
  font-variant-numeric: tabular-nums;
}
.when {
  white-space: nowrap;
  color: var(--gw-text-2);
}
</style>
