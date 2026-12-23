<script setup lang="ts" generic="R extends Record<string, any>">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import DataTable from "@/components/ui/DataTable.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SearchInput from "@/components/ui/SearchInput.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import ConfigEditSheet from "./ConfigEditSheet.vue";
import type { ConfigField, ConfigReset } from "./configForm";

/**
 * Frame of the System Configuration pages (the four designs share it): heading, a filter with
 * counts, search, the table with an edit button per row, the green "saved" note and the edit
 * sheet. Pages pass their columns (item.* slots go through to the table), filter and fields.
 * Without update permission the button reads "ดู" and the sheet is read-only.
 */
const props = defineProps<{
  subtitle: string;
  /** API line of the footnote, e.g. "GET /config/apps · PATCH …" */
  api: string;
  segments: { value: string; label: string }[];
  /** Counts per segment (data.summary of the GET) */
  summary?: Partial<Record<string, number>>;
  searchPlaceholder: string;
  /** Does a row belong to the segment and contain the (lower-case) search text */
  match: (row: R, segment: string, q: string) => boolean;
  /** Greyed rows (switched off / deleted) */
  dim?: (row: R) => boolean;
  headers: { title: string; key: string; align?: "start" | "end" | "center" }[];
  items: R[];
  itemValue: string;
  loading?: boolean;
  error?: string;
  minWidth?: number;
  // edit sheet
  prefix: string;
  titleOf: (row: R) => string;
  /** Line under the sheet title, e.g. "PATCH /config/apps/master_gateway" */
  subOf: (row: R) => string;
  fieldsOf: (row: R) => ConfigField<R>[];
  resetOf?: (row: R) => ConfigReset | null;
  save: (row: R, patch: Record<string, unknown>) => Promise<string[]>;
  /** Text added to the "saved" note, e.g. " · DestinationSchedule → INACTIVE" */
  savedExtra?: (row: R, fields: string[], patch: Record<string, unknown>) => string;
}>();
const emit = defineEmits<{ reload: [] }>();
const segment = defineModel<string>("segment", { required: true });

const { t } = useI18n();
const heading = usePageHeading();
const { can } = usePermission();
const canEdit = computed(() => can("update"));

const q = ref("");
const toast = ref("");

const segOptions = computed(() =>
  props.segments.map((s) => ({ ...s, count: props.summary?.[s.value] ?? props.items.filter((r) => props.match(r, s.value, "")).length })),
);
const rows = computed(() => {
  const text = q.value.trim().toLowerCase();
  return props.items.filter((r) => props.match(r, segment.value, text));
});
const tableHeaders = computed(() => [...props.headers, { title: t("common.actions"), key: "edit", align: "end" as const }]);

// Sheet: keyed by the row id, so a reload shows the fresh row
const selId = ref<unknown>(null);
const sheetOpen = ref(false);
const sel = computed(() => props.items.find((r) => r[props.itemValue] === selId.value) ?? null);
function edit(row: R) {
  selId.value = row[props.itemValue];
  toast.value = "";
  sheetOpen.value = true;
}

const saveSel = (patch: Record<string, unknown>) => (sel.value ? props.save(sel.value, patch) : Promise.resolve([]));

function onSaved(r: { fields: string[]; patch: Record<string, unknown> }) {
  const row = sel.value;
  if (!row) return;
  toast.value =
    t("cfg.saved", { title: props.titleOf(row), fields: r.fields.join(", ") }) + (props.savedExtra?.(row, r.fields, r.patch) ?? "");
  sheetOpen.value = false;
  emit("reload");
}
function onReset() {
  const row = sel.value;
  const reset = row && props.resetOf?.(row);
  if (reset) toast.value = t("cfg.reset.done", { name: reset.name, audit: reset.audit });
  sheetOpen.value = false;
  emit("reload");
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ subtitle }}</template>
  </PageHeader>

  <div class="cfg-page">
    <NoticeBox v-if="toast" tone="success">{{ toast }}</NoticeBox>
    <NoticeBox v-if="error" tone="danger">{{ error }}</NoticeBox>

    <div class="cfg-tools">
      <SegmentedFilter v-model="segment" :options="segOptions" :label="t('cfg.filterLabel')" />
      <div class="cfg-search">
        <SearchInput v-model="q" :label="t('cfg.search')" :placeholder="searchPlaceholder" />
      </div>
    </div>

    <BaseCard :label="t('cfg.listLabel')" flush>
      <DataTable
        :headers="tableHeaders"
        :items="rows"
        :item-value="itemValue"
        :items-per-page="-1"
        :loading="loading"
        :selected="sheetOpen ? selId : undefined"
        :row-class="(r: R) => (dim?.(r) ? 'cfg-row--dim' : undefined)"
        :min-width="minWidth ?? 960"
        small-headers
      >
        <template v-for="(_, name) in $slots" #[name]="slotProps">
          <slot :name="name" v-bind="slotProps ?? {}" />
        </template>
        <template #header.edit>
          <span class="d-sr-only">{{ t("common.actions") }}</span>
        </template>
        <template #item.edit="{ item }">
          <BaseButton size="xs" @click="edit(item)">{{ canEdit ? t("cfg.edit") : t("cfg.view") }}</BaseButton>
        </template>
        <template #no-data>
          <div class="cfg-empty">
            {{ loading ? t("common.loading") : q.trim() ? t("cfg.noMatch", { q: q.trim() }) : t("common.noData") }}
          </div>
        </template>
      </DataTable>
    </BaseCard>

    <i18n-t keypath="cfg.footnote" tag="p" class="gw-footnote" scope="global">
      <template #api>{{ api }}</template>
      <template #module><span class="font-mono">SYSTEM_CONFIG</span></template>
    </i18n-t>
  </div>

  <ConfigEditSheet
    v-model="sheetOpen"
    :row="sel"
    :title="sel ? titleOf(sel) : ''"
    :subtitle="sel ? subOf(sel) : ''"
    :fields="sel ? fieldsOf(sel) : []"
    :prefix="prefix"
    :reset="sel && resetOf ? resetOf(sel) : null"
    :readonly="!canEdit"
    :save="saveSel"
    @saved="onSaved"
    @reset="onReset"
  />
</template>

<style scoped>
.cfg-page {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.cfg-tools {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.cfg-search {
  flex: 0 1 300px;
  min-width: 200px;
}
.cfg-empty {
  padding: var(--gw-space-6);
  text-align: center;
  color: var(--gw-text-2);
}
:deep(tr.cfg-row--dim > td) {
  color: var(--gw-text-3);
  background: var(--gw-surface-muted);
}
</style>
