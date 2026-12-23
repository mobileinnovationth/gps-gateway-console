<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { configApi, type ConfigAppItem, type ConfigAppList } from "@/api";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { orDash } from "@/utils/format";
import ConfigDiffCell from "./ConfigDiffCell.vue";
import ConfigListPage from "./ConfigListPage.vue";
import { configJsonField, defaultConfigField, isDefault, type ConfigField, type ConfigReset } from "./configForm";

/** System Configuration / App (CfgApp.dc.html): dbo.App, only version, status and app_config can be edited. */
const { t } = useI18n();
const data = ref<ConfigAppList>({ items: [] });
const { loading, error, run } = useLoader();
const load = async () => {
  data.value = (await run(configApi.apps.list)) ?? data.value;
};
onMounted(load);

const STATUSES = ["RUNNING", "STOPPED", "MAINTENANCE", "ERROR"] as const;
const segment = ref("ALL");
const segments = computed(() => [{ value: "ALL", label: t("cfg.seg.all") }, ...STATUSES.map((s) => ({ value: s, label: s }))]);
const match = (r: ConfigAppItem, s: string, q: string) =>
  (s === "ALL" || r.status === s) && (!q || r.appId.toLowerCase().includes(q) || r.appName.toLowerCase().includes(q));

const statusTone = (s: string): BadgeTone =>
  s === "RUNNING" ? "success" : s === "MAINTENANCE" ? "warning" : s === "ERROR" ? "danger" : "neutral";

const headers = computed(() => [
  { title: t("cfgApp.col.app"), key: "appName" },
  { title: t("cfgApp.col.status"), key: "status" },
  { title: t("cfgApp.col.lastStatus"), key: "lastStatus" },
  { title: t("cfgApp.col.version"), key: "version" },
  { title: t("cfgApp.col.config"), key: "config" },
  { title: t("cfgApp.col.updatedAt"), key: "updatedAt" },
]);

/** Status choices come from the GET (statusOptions), not a fixed list */
const statusOptions = computed(() => data.value.statusOptions ?? ["RUNNING", "STOPPED", "MAINTENANCE"]);

const fieldsOf = (): ConfigField<ConfigAppItem>[] => [
  { key: "appId", label: t("cfgApp.field.appId"), kind: "ro" },
  { key: "appName", label: t("cfgApp.field.appName"), kind: "ro" },
  { key: "version", label: t("cfgApp.field.version"), kind: "text", max: 50, mono: true, hint: t("cfgApp.field.versionHint") },
  {
    key: "status",
    label: t("cfgApp.field.status"),
    kind: "select",
    options: statusOptions.value,
    hint: t("cfgApp.field.statusHint"),
    warn: (r, v) =>
      v !== r.status && v !== "RUNNING"
        ? t("cfgApp.field.statusWarn", { status: v }) + (r.appId === "master_gateway" ? t("cfgApp.field.statusWarnGateway") : "")
        : "",
  },
  configJsonField<ConfigAppItem>(t, { label: t("cfgApp.field.config"), max: 1_000_000, rows: 14 }),
  defaultConfigField<ConfigAppItem>(t("cfgApp.field.defaultConfig")),
];

const resetOf = (r: ConfigAppItem): ConfigReset => ({
  id: r.appId,
  url: `/config/apps/${r.appId}/reset`,
  audit: "APP_CONFIG_RESET",
  name: r.appName,
  disabled: isDefault(r),
  run: () => configApi.apps.reset(r.appId),
});

const save = async (r: ConfigAppItem, patch: Record<string, unknown>) => (await configApi.apps.patch(r.appId, patch)).fields ?? [];
</script>

<template>
  <ConfigListPage
    v-model:segment="segment"
    :subtitle="t('cfgApp.subtitle')"
    :api="t('cfgApp.api')"
    :segments="segments"
    :summary="data.summary"
    :search-placeholder="t('cfgApp.searchPlaceholder')"
    :match="match"
    :dim="(r) => r.status === 'STOPPED'"
    :headers="headers"
    :items="data.items"
    item-value="appId"
    :loading="loading"
    :error="error"
    :min-width="1100"
    prefix="CONFIG_APP"
    :title-of="(r) => r.appName"
    :sub-of="(r) => `PATCH /config/apps/${r.appId}`"
    :fields-of="fieldsOf"
    :reset-of="resetOf"
    :save="save"
    @reload="load"
  >
    <template #item.appName="{ item }">
      <div class="strong">{{ item.appName }}</div>
      <div class="sub font-mono">{{ item.appId }}</div>
    </template>
    <template #item.status="{ item }">
      <StatusBadge :tone="statusTone(item.status)">{{ item.status }}</StatusBadge>
    </template>
    <template #item.lastStatus="{ item }">{{ orDash(item.lastStatus) }}</template>
    <template #item.version="{ item }"><span class="font-mono mono-sm">{{ orDash(item.version) }}</span></template>
    <template #item.config="{ item }"><ConfigDiffCell :row="item" /></template>
    <template #item.updatedAt="{ item }"><span class="when">{{ orDash(item.updatedAt) }}</span></template>
  </ConfigListPage>
</template>

<style scoped>
.strong {
  font-weight: 600;
}
.sub {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.mono-sm {
  font-size: var(--gw-font-size-xs);
}
.when {
  white-space: nowrap;
  color: var(--gw-text-2);
}
</style>
