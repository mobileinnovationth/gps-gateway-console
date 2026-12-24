<script setup lang="ts">
import dayjs from "dayjs";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  transactionLogApi,
  type TransactionLogPage,
  type TransactionLogQuery,
  type TransactionLogRow,
} from "@/api";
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
import { usePermission } from "@/composables/usePermission";
import { tr } from "@/i18n";
import {
  downloadExcel,
  exportColumns,
  MAX_RANGE_HOURS,
  rangeHours,
  retentionMin,
  toApiDate,
  toInputDate,
} from "@/utils/format";
import TransactionLogDrawer from "./TransactionLogDrawer.vue";
import {
  dash,
  datePart,
  durationText,
  is2xx,
  MAX_PAGE_SIZE,
  PAGE_SIZES,
  SLOW_SEC,
  statusText,
  statusTone,
  timePart,
} from "./transactionLog";

type Row = TransactionLogRow;
type Quick = "15m" | "1h" | "6h" | "24h" | "custom";
/** Minutes back from now for each quick range */
const QUICK_MINUTES: Record<Exclude<Quick, "custom">, number> = {
  "15m": 15,
  "1h": 60,
  "6h": 360,
  "24h": 1440,
};
/** Rows are kept 30 days */
const KEEP = "30D";
/** Safety stop for the export loop (200 × 500 = 100,000 rows) */
const MAX_EXPORT_PAGES = 200;

const headers = [
  { title: "txLog.col.sendTime", key: "sendTime", sortable: false },
  { title: "App", key: "appId", sortable: false },
  { title: "txLog.col.destination", key: "destination", sortable: false },
  { title: "txLog.col.duration", key: "responseSec", sortable: false, align: "end" as const },
  { title: "HTTP", key: "status", sortable: false },
  { title: "txLog.col.message", key: "message", sortable: false },
  { title: "", key: "view", sortable: false, align: "end" as const },
];

/** Excel titles of the known fields; any other field follows, titled by its key */
const exportHeaders = [
  { title: "tl_id", key: "id" },
  { title: "appId", key: "appId" },
  { title: "type", key: "type" },
  { title: "protocol", key: "protocol" },
  { title: "destination", key: "destination" },
  { title: "port", key: "port" },
  { title: "sendTime", key: "sendTime" },
  { title: "responseTime", key: "responseTime" },
  { title: "responseSec", key: "responseSec" },
  { title: "status", key: "status" },
  { title: "message", key: "message" },
  { title: "createdAt", key: "createdAt" },
];

const { t } = useI18n();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

// ---- Filters
const from = ref("");
const to = ref("");
const destination = ref("");
const status = ref("");
const minFrom = computed(() => retentionMin(KEEP));

// A quick range sets the dates (ending now); editing a date by hand clears it
const quick = ref<Quick>("1h");
let quickRange = ["", ""];
function setQuick(v: Quick) {
  quick.value = v;
  if (v === "custom") return;
  const now = dayjs();
  quickRange = [toInputDate(now.subtract(QUICK_MINUTES[v], "minute")), toInputDate(now)];
  [from.value, to.value] = quickRange;
}
setQuick("1h");
watch([from, to], ([f, e]) => {
  if (f !== quickRange[0] || e !== quickRange[1]) quick.value = "custom";
});
const quickModel = computed({ get: () => quick.value, set: setQuick });
// No "custom" button in the design: a range edited by hand leaves none pressed
const quickOptions = computed(() => [
  { value: "15m" as Quick, label: t("txLog.minutes", { n: 15 }) },
  { value: "1h" as Quick, label: t("txLog.hours", { n: 1 }) },
  { value: "6h" as Quick, label: t("txLog.hours", { n: 6 }) },
  { value: "24h" as Quick, label: t("txLog.hours", { n: 24 }) },
]);

/** HTTP status takes digits only */
function onStatus(v: string | null) {
  status.value = (v ?? "").replace(/[^0-9]/g, "").slice(0, 3);
}

const tooLong = computed(
  () => !!from.value && !!to.value && rangeHours(from.value, to.value) > MAX_RANGE_HOURS,
);
const valid = computed(() => !!from.value && !!to.value && !tooLong.value);

// ---- Search: filters are frozen on search; paging and Export reuse them
const page = ref(1);
const pageSize = ref(PAGE_SIZES[0]);
const applied = ref<Omit<TransactionLogQuery, "page" | "pageSize">>();
const res = ref<TransactionLogPage>();

async function load() {
  const f = applied.value;
  if (!f) return;
  const r = await run(() =>
    transactionLogApi.list({ ...f, page: page.value, pageSize: pageSize.value }),
  );
  if (r && f === applied.value) res.value = r;
}

/** Search from page 1; filters left empty are not sent */
function search() {
  if (!valid.value) {
    error.value = t("txLog.rangeTooLong", { hours: MAX_RANGE_HOURS });
    return;
  }
  const dest = destination.value.trim();
  applied.value = {
    from: toApiDate(from.value),
    to: toApiDate(to.value),
    ...(dest ? { destination: dest } : {}),
    ...(status.value ? { status: Number(status.value) } : {}),
  };
  drawer.value = false;
  // Changing the page loads through the watch below
  if (page.value === 1) load();
  else page.value = 1;
}

watch(page, load);
watch(pageSize, () => {
  if (page.value === 1) load();
  else page.value = 1;
});

const rows = computed(() => res.value?.items ?? []);
const total = computed(() => res.value?.total ?? 0);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
// The API has no counts per status, so they are counted on the page shown
const pageCounts = computed(() => {
  const ok = rows.value.filter((r) => is2xx(r.status)).length;
  return { ok, other: rows.value.length - ok };
});
const tableHeaders = computed(() => headers.map((h) => ({ ...h, title: tr(h.title) })));

// ---- Detail drawer
const drawer = ref(false);
const selected = ref<Row>();
function openRow(r: Row) {
  selected.value = r;
  drawer.value = true;
}
const selectedId = computed(() => (drawer.value ? selected.value?.id : undefined));

// ---- Export every row of the last search, page by page, as the API sends them (newest first)
const exporting = ref(false);
async function exportExcel() {
  const f = applied.value;
  if (!f) return;
  exporting.value = true;
  try {
    const all = await run(async () => {
      const out: Row[] = [];
      for (let p = 1; p <= MAX_EXPORT_PAGES; p++) {
        const r = await transactionLogApi.list({ ...f, page: p, pageSize: MAX_PAGE_SIZE });
        out.push(...r.items);
        if (!r.items.length || out.length >= r.total) break;
      }
      return out;
    });
    if (!all?.length) return;
    const items = all as unknown as Record<string, unknown>[];
    await downloadExcel(
      `${menuItem.value?.name ?? "transaction-log"}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
      exportColumns(exportHeaders, items),
      items,
    );
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("txLog.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <BaseCard :label="t('common.filters')">
      <div class="search">
        <div class="search__row">
          <DateRangeFields
            v-model:from="from"
            v-model:to="to"
            :min="minFrom"
            :max-hours="MAX_RANGE_HOURS"
            stacked
          />
          <FormField :label="t('txLog.quick')" class="search__fixed" group>
            <SegmentedFilter v-model="quickModel" :options="quickOptions" :label="t('txLog.quick')" />
          </FormField>
        </div>

        <div class="search__row">
          <FormField :label="t('txLog.destination')" class="search__dest">
            <v-text-field
              v-model="destination"
              type="search"
              :placeholder="t('txLog.destinationPlaceholder')"
              class="gw-field"
              variant="outlined"
              density="compact"
              hide-details
              @keyup.enter="search"
            />
          </FormField>
          <FormField :label="t('txLog.status')" class="search__status">
            <v-text-field
              :model-value="status"
              inputmode="numeric"
              maxlength="3"
              :placeholder="t('txLog.statusPlaceholder')"
              class="gw-field mono-input"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="onStatus"
              @keyup.enter="search"
            />
          </FormField>
          <BaseButton variant="primary" :loading="loading && !exporting" :disabled="!valid" @click="search">
            {{ t("common.search") }}
          </BaseButton>
        </div>

        <NoticeBox v-if="tooLong" tone="danger">
          {{ t("txLog.rangeTooLong", { hours: MAX_RANGE_HOURS }) }}
        </NoticeBox>

        <p class="gw-footnote api-note">{{ t("txLog.hint") }}</p>
      </div>
    </BaseCard>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <span class="count" role="status">
          <strong>{{ res ? total.toLocaleString() : "—" }}</strong>
          {{ t("txLog.records") }}
          <span v-if="res" class="muted">
            {{ t("txLog.pageCounts", pageCounts) }}
          </span>
        </span>
        <span class="tools">
          <span class="per-page">
            <span aria-hidden="true">{{ t("txLog.perPage") }}</span>
            <v-select
              v-model="pageSize"
              :items="PAGE_SIZES"
              :aria-label="t('txLog.perPage')"
              class="gw-field per-page__select"
              variant="outlined"
              density="compact"
              hide-details
            />
          </span>
          <BaseButton
            v-if="can('export')"
            data-tour="export"
            size="xs"
            icon="mdi-microsoft-excel"
            :disabled="!total"
            :loading="exporting"
            @click="exportExcel"
          >
            {{ t("common.exportExcel") }}
          </BaseButton>
        </span>
      </template>

      <div v-if="error" class="alerts">
        <NoticeBox tone="danger">{{ error }}</NoticeBox>
      </div>

      <DataTable
        v-model:page="page"
        :items-per-page="pageSize"
        :headers="tableHeaders"
        :items="rows"
        :items-length="total"
        item-value="id"
        :selected="selectedId"
        :loading="loading && !exporting"
        :min-width="1040"
        small-headers
      >
        <template #no-data>
          <div v-if="!res" class="empty empty--start">
            <i18n-t keypath="txLog.notSearched" scope="global" tag="span">
              <template #search><strong>{{ t("common.search") }}</strong></template>
            </i18n-t>
          </div>
          <div v-else class="empty">{{ t("txLog.noData") }}</div>
        </template>
        <template #footer-info>
          <template v-if="!res">{{ t("txLog.notSearchedShort") }}</template>
          <template v-else>
            {{ t("txLog.page", { page, pages: pageCount.toLocaleString(), size: pageSize }) }}
          </template>
        </template>
        <template #item.sendTime="{ value }">
          <span class="nowrap tabular">{{ datePart(value) || "—" }}</span>
          <span class="cell-sub nowrap tabular">{{ timePart(value) }}</span>
        </template>
        <template #item.appId="{ value }">
          <span class="font-mono app">{{ dash(value) }}</span>
        </template>
        <template #item.destination="{ value }">
          <span class="font-mono dest">{{ dash(value) }}</span>
        </template>
        <template #item.responseSec="{ value }">
          <span :class="['nowrap', 'tabular', { slow: value != null && value >= SLOW_SEC }]">
            {{ durationText(value) }}
          </span>
        </template>
        <template #item.status="{ value }">
          <StatusBadge :tone="statusTone(value)" class="nowrap">{{ statusText(value) }}</StatusBadge>
        </template>
        <template #item.message="{ value }">
          <span class="message">{{ dash(value) }}</span>
        </template>
        <template #item.view="{ item }">
          <BaseButton size="xs" :aria-label="t('txLog.viewLabel', { id: item.id })" @click="openRow(item)">
            {{ t("txLog.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <TransactionLogDrawer v-model="drawer" :row="selected" />
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.search {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.search__row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--gw-space-3);
}
.search__row :deep(.gw-date-range__field) {
  flex: 1 1 200px;
}
.search__fixed {
  flex: none;
}
.search__dest {
  flex: 2 1 320px;
}
.search__status {
  flex: 0 1 160px;
}
.mono-input :deep(input) {
  font-family: var(--gw-font-mono);
}
.api-note {
  margin: 0;
  padding-top: var(--gw-space-3);
  border-top: 1px solid var(--gw-border-row);
  font-size: var(--gw-font-size-2xs);
}
.count {
  font-size: var(--gw-font-size-sm);
}
.tools {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
}
.per-page {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.per-page__select {
  width: 96px;
  flex: none;
}
.alerts {
  padding: var(--gw-space-3) var(--gw-space-4) 0;
}
.empty {
  padding: var(--gw-space-6);
  text-align: center;
  color: var(--gw-text-2);
}
.empty--start {
  padding: 40px 32px;
}
.muted {
  color: var(--gw-text-3);
}
.cell-sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.nowrap {
  white-space: nowrap;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
.app {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}
.dest {
  display: block;
  max-width: 320px;
  font-size: var(--gw-font-size-2xs);
  word-break: break-all;
}
.slow {
  color: var(--gw-danger);
  font-weight: 600;
}
.message {
  display: block;
  min-width: 200px;
  max-width: 380px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
  word-break: break-word;
}
</style>
