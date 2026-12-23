<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { configApi, type ConfigCategoryItem, type ConfigList } from "@/api";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { orDash } from "@/utils/format";
import ConfigDiffCell from "./ConfigDiffCell.vue";
import ConfigListPage from "./ConfigListPage.vue";
import { configJsonField, defaultConfigField, isDefault, type ConfigField, type ConfigReset } from "./configForm";

/** System Configuration / Category (CfgCategory.dc.html): only deleted and config can be edited. */
const { t } = useI18n();
const data = ref<ConfigList<ConfigCategoryItem, "ALL" | "ACTIVE" | "DELETED">>({ items: [] });
const { loading, error, run } = useLoader();
const load = async () => {
  data.value = (await run(configApi.categories.list)) ?? data.value;
};
onMounted(load);

const segment = ref("ACTIVE");
const segments = computed(() => [
  { value: "ACTIVE", label: t("cfg.seg.active") },
  { value: "DELETED", label: t("cfg.seg.deleted") },
  { value: "ALL", label: t("cfg.seg.all") },
]);
const match = (r: ConfigCategoryItem, s: string, q: string) =>
  (s === "ALL" || (s === "DELETED") === r.deleted) &&
  (!q || r.categoryId.toLowerCase().includes(q) || r.categoryName.toLowerCase().includes(q));

const headers = computed(() => [
  { title: t("cfgCategory.col.categoryId"), key: "categoryId" },
  { title: t("cfgCategory.col.name"), key: "categoryName" },
  { title: t("cfgCategory.col.config"), key: "config" },
  { title: t("cfgCategory.col.status"), key: "deleted" },
  { title: t("cfgCategory.col.updatedAt"), key: "updatedAt" },
]);

const titleOf = (r: ConfigCategoryItem) => t("cfgCategory.title", { id: r.categoryId });

const fieldsOf = (): ConfigField<ConfigCategoryItem>[] => [
  { key: "categoryId", label: t("cfgCategory.field.categoryId"), kind: "ro" },
  { key: "categoryName", label: t("cfgCategory.field.categoryName"), kind: "ro" },
  {
    key: "deleted",
    label: t("cfgCategory.field.deleted"),
    kind: "bool",
    boolLabels: [t("cfg.deletedOptions.off"), t("cfg.deletedOptions.on")],
    warn: (r, v) =>
      v === "true" && !r.deleted
        ? t("cfgCategory.field.warnOff", { id: r.categoryId })
        : v === "false" && r.deleted
          ? t("cfgCategory.field.warnOn", { id: r.categoryId })
          : "",
  },
  configJsonField<ConfigCategoryItem>(t, {
    label: t("cfgCategory.field.config"),
    max: 1000,
    rows: 10,
    hint: t("cfgCategory.field.configHint"),
  }),
  defaultConfigField<ConfigCategoryItem>(t("cfgCategory.field.defaultConfig")),
];

const resetOf = (r: ConfigCategoryItem): ConfigReset => ({
  id: r.categoryId,
  url: `/config/categories/${r.categoryId}/reset`,
  audit: "CATEGORY_CONFIG_RESET",
  name: titleOf(r),
  disabled: isDefault(r),
  run: () => configApi.categories.reset(r.categoryId),
});

const save = async (r: ConfigCategoryItem, patch: Record<string, unknown>) =>
  (await configApi.categories.patch(r.categoryId, patch)).fields ?? [];
</script>

<template>
  <ConfigListPage
    v-model:segment="segment"
    :subtitle="t('cfgCategory.subtitle')"
    :api="t('cfgCategory.api')"
    :segments="segments"
    :summary="data.summary"
    :search-placeholder="t('cfgCategory.searchPlaceholder')"
    :match="match"
    :dim="(r) => r.deleted"
    :headers="headers"
    :items="data.items"
    item-value="categoryId"
    :loading="loading"
    :error="error"
    :min-width="860"
    prefix="CONFIG_CATEGORY"
    :title-of="titleOf"
    :sub-of="(r) => `PATCH /config/categories/${r.categoryId}`"
    :fields-of="fieldsOf"
    :reset-of="resetOf"
    :save="save"
    @reload="load"
  >
    <template #item.categoryId="{ item }"><span class="font-mono id">{{ item.categoryId }}</span></template>
    <template #item.config="{ item }"><ConfigDiffCell :row="item" /></template>
    <template #item.deleted="{ item }">
      <StatusBadge :tone="item.deleted ? 'neutral' : 'success'">
        {{ item.deleted ? t("cfg.seg.deleted") : t("cfg.seg.active") }}
      </StatusBadge>
    </template>
    <template #item.updatedAt="{ item }"><span class="when">{{ orDash(item.updatedAt) }}</span></template>
  </ConfigListPage>
</template>

<style scoped>
.id {
  font-weight: 700;
}
.when {
  white-space: nowrap;
  color: var(--gw-text-2);
}
</style>
