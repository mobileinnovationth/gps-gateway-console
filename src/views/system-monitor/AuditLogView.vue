<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { auditLogApi, type AuditLogPage, type AuditLogQuery, type AuditLogRow } from "@/api";
import DateRangeFields from "@/components/DateRangeFields.vue";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import DataTable from "@/components/ui/DataTable.vue";
import FormField from "@/components/ui/FormField.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { orDash, rangeHours, toApiDate, toInputDate } from "@/utils/format";
import AuditLogDrawer from "./AuditLogDrawer.vue";
import {
  actionTone,
  datePart,
  MAX_DAYS,
  moduleTone,
  PAGE_SIZE,
  PAGE_SIZES,
  summary,
  timePart,
} from "./auditLog";

type Quick = "today" | "7d" | "31d" | "custom";

const MAX_HOURS = MAX_DAYS * 24;
/** Days back (besides today) for each quick range; each ends at the end of today */
const QUICK_DAYS: Record<Exclude<Quick, "custom">, number> = {
  today: 0,
  "7d": 6,
  "31d": MAX_DAYS - 1,
};

const { t } = useI18n();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

// Search (sent to the API)
const quick = ref<Quick>("today");
const from = ref("");
const to = ref("");
const user = ref("");
const page = ref(1);
const pageSize = ref(PAGE_SIZE);
/** Body of the last search; paging reuses it */
const applied = ref<Omit<AuditLogQuery, "page" | "pageSize">>();
const res = ref<AuditLogPage>();

// A quick range sets the dates; editing a date by hand switches to "custom"
let quickRange = ["", ""];
function setQuick(v: Quick) {
  quick.value = v;
  if (v === "custom") return;
  quickRange = [
    toInputDate(dayjs().startOf("day").subtract(QUICK_DAYS[v], "day")),
    toInputDate(dayjs().endOf("day")),
  ];
  [from.value, to.value] = quickRange;
}
setQuick("today");
watch([from, to], ([f, e]) => {
  if (f !== quickRange[0] || e !== quickRange[1]) quick.value = "custom";
});
const quickModel = computed({ get: () => quick.value, set: setQuick });
const quickOptions = computed(() => [
  { value: "today" as Quick, label: t("auditLog.today") },
  { value: "7d" as Quick, label: t("auditLog.days", { n: 7 }) },
  { value: "31d" as Quick, label: t("auditLog.days", { n: MAX_DAYS }) },
  { value: "custom" as Quick, label: t("auditLog.custom") },
]);

const tooLong = computed(
  () => !!from.value && !!to.value && rangeHours(from.value, to.value) > MAX_HOURS,
);
const valid = computed(() => !!from.value && !!to.value && !tooLong.value);

async function load() {
  if (!applied.value) return;
  const r = await run(() =>
    auditLogApi.search({ ...applied.value!, page: page.value, pageSize: pageSize.value }),
  );
  if (r) res.value = r;
}

/** Search the range + user from page 1 (an empty user is left out of the body) */
function search() {
  if (!valid.value) {
    error.value = t("auditLog.rangeTooLong", { days: MAX_DAYS });
    return;
  }
  applied.value = {
    from: toApiDate(from.value),
    // The picker has minutes only; include the whole last minute (… 23:59:59)
    to: dayjs(to.value).endOf("minute").format("YYYY-MM-DD HH:mm:ss"),
    username: (user.value ?? "").trim() || undefined,
  };
  clearWeb();
  // Changing the page loads through the watch below
  if (page.value === 1) load();
  else page.value = 1;
}
watch([page, pageSize], load);
// The design opens on today's entries
onMounted(search);

// Module / Action: filters on the loaded page only (not sent to the API)
const mod = ref("");
const act = ref("");
function clearWeb() {
  mod.value = "";
  act.value = "";
}
const loaded = computed(() => res.value?.items ?? []);
const total = computed(() => res.value?.total ?? 0);
const rows = computed(() =>
  loaded.value.filter((r) => (!mod.value || r.module === mod.value) && (!act.value || r.action === act.value)),
);
const distinct = (key: "module" | "action") => [...new Set(loaded.value.map((r) => r[key]))].sort();
const modules = computed(() => distinct("module"));
const actions = computed(() => distinct("action"));
const allOption = computed(() => ({ title: t("auditLog.all"), value: "" }));
const moduleItems = computed(() => [allOption.value, ...modules.value.map((m) => ({ title: m, value: m }))]);
const actionItems = computed(() => [allOption.value, ...actions.value.map((a) => ({ title: a, value: a }))]);
const moduleChips = computed(() =>
  modules.value.map((m) => ({ module: m, count: loaded.value.filter((r) => r.module === m).length })),
);
const webFiltered = computed(() => !!(mod.value || act.value));
/** More rows in the range than on this page, so Module / Action can miss some */
const multiPage = computed(() => total.value > loaded.value.length);

const headers = computed(() => [
  { title: t("auditLog.col.time"), key: "createdAt", sortable: false },
  { title: t("auditLog.col.user"), key: "username", sortable: false },
  { title: "Module", key: "module", sortable: false },
  { title: "Action", key: "action", sortable: false },
  { title: t("auditLog.col.detail"), key: "detail", sortable: false },
  { title: "IP", key: "ipAddress", sortable: false },
  { title: "", key: "view", sortable: false, align: "end" as const },
]);

// Detail sheet
const drawer = ref(false);
const selected = ref<AuditLogRow>();
function openDetail(r: AuditLogRow) {
  selected.value = r;
  drawer.value = true;
}
const selectedId = computed(() => (drawer.value ? selected.value?.id : undefined));
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("auditLog.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <BaseCard :label="t('common.filters')">
      <div class="filter-card">
        <div class="row">
          <DateRangeFields v-model:from="from" v-model:to="to" :max-hours="MAX_HOURS" stacked />
          <FormField :label="t('auditLog.quick')" class="seg-field" group>
            <SegmentedFilter v-model="quickModel" :options="quickOptions" :label="t('auditLog.quick')" />
          </FormField>
        </div>
        <div class="row row--end">
          <FormField :label="t('auditLog.user')" class="user-field">
            <v-text-field
              v-model="user"
              type="search"
              :placeholder="t('auditLog.userPlaceholder')"
              class="gw-field"
              variant="outlined"
              density="compact"
              clearable
              hide-details
              @keyup.enter="search"
            />
          </FormField>
          <BaseButton variant="primary" :loading="loading" :disabled="!valid" @click="search">
            {{ t("common.search") }}
          </BaseButton>
        </div>
        <NoticeBox v-if="tooLong" tone="danger">{{ t("auditLog.rangeTooLong", { days: MAX_DAYS }) }}</NoticeBox>
        <p class="footnote">{{ t("auditLog.footnote", { days: MAX_DAYS }) }}</p>
      </div>
    </BaseCard>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <span class="count" role="status">
          {{ t("auditLog.showing") }} <strong>{{ rows.length.toLocaleString() }}</strong>
          {{ t("auditLog.ofLoaded", { loaded: loaded.length.toLocaleString() }) }}
          <span class="muted">{{ t("auditLog.totalInRange", { total: total.toLocaleString() }) }}</span>
        </span>
        <div class="web-filters">
          <span class="web-filters__label">{{ t("auditLog.filterResults") }}</span>
          <label class="inline-field">
            Module
            <v-select
              v-model="mod"
              :items="moduleItems"
              class="gw-field mono-select"
              variant="outlined"
              density="compact"
              hide-details
            />
          </label>
          <label class="inline-field">
            Action
            <v-select
              v-model="act"
              :items="actionItems"
              class="gw-field mono-select"
              variant="outlined"
              density="compact"
              hide-details
            />
          </label>
          <button v-if="webFiltered" type="button" class="link-btn" @click="clearWeb">
            {{ t("auditLog.clearFilters") }}
          </button>
        </div>
      </template>

      <div v-if="moduleChips.length" class="chips" role="group" aria-label="Module">
        <button
          v-for="c in moduleChips"
          :key="c.module"
          type="button"
          :class="['chip', 'font-mono', { 'chip--on': mod === c.module }]"
          :aria-pressed="mod === c.module"
          @click="mod = mod === c.module ? '' : c.module"
        >
          {{ c.module }} <span class="chip__count">{{ c.count }}</span>
        </button>
      </div>
      <div v-if="multiPage" class="page-note" role="status">{{ t("auditLog.pageOnly") }}</div>
      <div v-if="error" class="alerts">
        <NoticeBox tone="danger">{{ error }}</NoticeBox>
      </div>

      <DataTable
        v-model:page="page"
        v-model:items-per-page="pageSize"
        :headers="headers"
        :items="rows"
        :items-length="total"
        item-value="id"
        :selected="selectedId"
        :loading="loading"
        :page-sizes="PAGE_SIZES"
        :no-data-text="t('auditLog.noData')"
        :min-width="960"
        small-headers
      >
        <template #item.createdAt="{ value }">
          <span class="nowrap tabular">{{ datePart(value) || "-" }}</span>
          <span class="cell-sub nowrap tabular">{{ timePart(value) }}</span>
        </template>
        <template #item.username="{ value }">
          <span class="font-mono mono-sm nowrap">{{ value }}</span>
        </template>
        <template #item.module="{ value }">
          <StatusBadge :tone="moduleTone(value)" class="font-mono nowrap">{{ value }}</StatusBadge>
        </template>
        <template #item.action="{ value }">
          <StatusBadge :tone="actionTone(value)" class="font-mono nowrap">{{ value }}</StatusBadge>
        </template>
        <template #item.detail="{ value }">
          <span class="summary font-mono">{{ summary(value) }}</span>
        </template>
        <template #item.ipAddress="{ value }">
          <span class="font-mono mono-sm muted">{{ orDash(value) }}</span>
        </template>
        <template #item.view="{ item }">
          <BaseButton size="xs" :aria-label="`${t('auditLog.view')} audit_id ${item.id}`" @click="openDetail(item)">
            {{ t("auditLog.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <AuditLogDrawer v-model="drawer" :row="selected" />
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.filter-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--gw-space-3);
}
.row--end {
  align-items: flex-end;
}
.row :deep(.gw-date-range__field) {
  flex: 1 1 200px;
}
.seg-field {
  flex: none;
}
.user-field {
  flex: 1 1 280px;
}
.footnote {
  margin: 0;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.count {
  font-size: var(--gw-font-size-sm);
}
.muted {
  color: var(--gw-text-3);
}
.web-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
}
.web-filters__label {
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  color: var(--gw-text-3);
}
.inline-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.mono-select {
  min-width: 170px;
  font-family: var(--gw-font-mono);
}
.mono-select :deep(.v-field) {
  --v-input-control-height: var(--gw-control-height-sm);
  font-size: var(--gw-font-size-xs);
}
.link-btn {
  min-height: var(--gw-control-height-sm);
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: var(--gw-primary);
  font-size: var(--gw-font-size-xs);
  cursor: pointer;
}
.link-btn:hover {
  color: var(--gw-primary-hover);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px var(--gw-space-4);
  border-bottom: 1px solid var(--gw-border-row);
  background: var(--gw-surface-muted);
}
.chip {
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-pill);
  background: var(--gw-surface);
  color: var(--gw-text-2);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  cursor: pointer;
}
.chip--on {
  border-color: var(--gw-primary);
  background: var(--gw-primary-soft);
  color: var(--gw-primary);
}
.chip__count {
  font-weight: 400;
}
.page-note {
  padding: var(--gw-space-2) var(--gw-space-4);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-badge-warning-fg);
  background: var(--gw-badge-warning-bg);
}
.alerts {
  padding: var(--gw-space-3) var(--gw-space-4) 0;
}
.cell-sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.mono-sm {
  font-size: var(--gw-font-size-xs);
}
.nowrap {
  white-space: nowrap;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
.summary {
  display: block;
  min-width: 220px;
  max-width: 360px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
  word-break: break-all;
}
</style>
