<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  type DLTHistoryPage,
  type DLTHistoryRequest,
  type DLTHistoryResponse,
  type DLTHistorySummary,
  type ProxyList,
} from "@/api";
import DateRangeFields from "@/components/DateRangeFields.vue";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import DataTable from "@/components/ui/DataTable.vue";
import FormField from "@/components/ui/FormField.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { tr } from "@/i18n";
import {
  defaultRange,
  todayRange,
  downloadExcel,
  exportColumns,
  MAX_RANGE_HOURS,
  orDash,
  rangeHours,
  toApiDate,
} from "@/utils/format";
import DltHistoryDrawer from "./DltHistoryDrawer.vue";
import {
  DLT_MAX_PAGE_SIZE,
  DLT_PAGE_SIZES,
  DLT_STATUS,
  dltStatus,
  delayRowClass,
  receiveDelayColor,
  receiveDelayFill,
} from "./dlt";
import {
  sortRows,
  timeValue,
  type SortItem,
  type SortValue,
} from "@/utils/sort";
import { dateOnly, diffText, timeMs } from "./lastStatus";

const headers = [
  { title: "dltHistory.col.recordTime", key: "recordTime" },
  { title: "dltHistory.col.receiveTime", key: "receiveTime" },
  { title: "dltHistory.col.sentTime", key: "sentTime" },
  { title: "dltHistory.col.type", key: "typeLocation" },
  { title: "Unit ID", key: "unitId" },
  { title: "dltHistory.col.driver", key: "driverId" },
  { title: "dltHistory.col.speed", key: "speed", align: "end" as const },
  { title: "col.status", key: "sentStatus" },
  { title: "", key: "view", align: "end" as const, sortable: false },
];

const exportHeaders = [
  { title: "col.recordTime", key: "recordTime" },
  { title: "col.receiveTime", key: "receiveTime" },
  { title: "col.sentTime", key: "sentTime" },
  { title: "col.serialNo", key: "serialNo" },
  { title: "col.plateNo", key: "plateNo" },
  { title: "col.proxyCode", key: "proxyCode" },
  { title: "col.tmId", key: "tmId" },
  { title: "col.type", key: "typeLocation" },
  { title: "Unit ID", key: "unitId" },
  { title: "col.latitude", key: "lat" },
  { title: "col.longitude", key: "lon" },
  { title: "col.speed", key: "speed" },
  { title: "col.course", key: "course" },
  { title: "col.engine", key: "engineStatus" },
  { title: "col.sats", key: "numSats" },
  { title: "col.gsmRssi", key: "gsmRssi" },
  { title: "extPower", key: "extPower" },
  { title: "col.driver", key: "driverId" },
  { title: "col.sentStatus", key: "sentStatus" },
];

type Quick = "1h" | "6h" | "24h" | "custom";
const QUICK_HOURS: Record<Exclude<Quick, "custom">, number> = {
  "1h": 1,
  "6h": 6,
  "24h": 24,
};

const { t } = useI18n();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

const devices = ref<ProxyList[]>([]);
const mId = ref<number>();
const [from, to] = defaultRange(1).map((v) => ref(v));
const pageSize = ref(DLT_PAGE_SIZES[0]);
const page = ref(1);

// ---- Quick ranges: set the dates; editing a date by hand switches to "custom"
const quick = ref<Quick>("1h");
let quickRange = ["", ""];
function setQuick(v: Quick) {
  quick.value = v;
  if (v === "custom") return;
  // 24h = today 00:00–23:59; the others end now
  quickRange = v === "24h" ? todayRange() : defaultRange(QUICK_HOURS[v]);
  [from.value, to.value] = quickRange;
}
setQuick("1h");
const quickModel = computed({ get: () => quick.value, set: setQuick });
const quickOptions = computed(() => [
  ...(["1h", "6h", "24h"] as const).map((v) => ({
    value: v as Quick,
    label: t("lastStatus.unit.hour", { n: QUICK_HOURS[v] }),
  })),
  { value: "custom" as Quick, label: t("dltHistory.custom") },
]);
watch([from, to], ([f, e]) => {
  if (f !== quickRange[0] || e !== quickRange[1]) quick.value = "custom";
});

const tooLong = computed(
  () =>
    !!from.value &&
    !!to.value &&
    rangeHours(from.value, to.value) > MAX_RANGE_HOURS,
);
const valid = computed(
  () => mId.value != null && !!from.value && !!to.value && !tooLong.value,
);

// ---- Search: the filters are frozen on search; paging reuses them
type Filters = Pick<DLTHistoryRequest, "mId" | "start" | "end">;
const applied = ref<Filters>();
const res = ref<DLTHistoryPage>();
/** Every row, newest first; only when the backend does not page */
const allRows = ref<DLTHistoryResponse[]>([]);

const byRecordTime = (a: DLTHistoryResponse, b: DLTHistoryResponse) =>
  dayjs(a.recordTime).valueOf() - dayjs(b.recordTime).valueOf();

async function fetchPage(p: number) {
  const f = applied.value;
  if (!f) return;
  const r = await run(() =>
    deviceApi.dltHistory({
      ...f,
      page: p,
      pageSize: pageSize.value,
      order: apiOrder.value,
    }),
  );
  if (!r || f !== applied.value) return;
  res.value = r;
  page.value = p;
  allRows.value = r.serverPaged ? [] : [...r.items].sort(byRecordTime).reverse();
}

function search() {
  if (mId.value == null) {
    error.value = t("monitoring.selectDevice");
    return;
  }
  if (rangeHours(from.value, to.value) > MAX_RANGE_HOURS) {
    error.value = t("monitoring.rangeTooLong", { hours: MAX_RANGE_HOURS });
    return;
  }
  applied.value = {
    mId: mId.value,
    start: toApiDate(from.value),
    end: toApiDate(to.value),
  };
  fetchPage(1);
}

function goTo(p: number) {
  // Clicking a header makes the table ask for page 1: sorting is handled by the watches
  // below; and pages are not changed while a page is loading
  if (sorting || loading.value) return;
  if (res.value?.serverPaged) fetchPage(p);
  else page.value = p;
}
watch(pageSize, () => {
  if (res.value?.serverPaged) fetchPage(1);
  else page.value = 1;
});

// ---- Column sort. Unpaged backend: over every row, before paging.
// Paged backend: recordTime goes to the API as `order` (whole range);
// other columns can only sort the page that is loaded.
const sortBy = ref<SortItem[]>([]);
let sorting = false;
function onSort(v: SortItem[]) {
  sortBy.value = v;
  sorting = true;
  queueMicrotask(() => (sorting = false));
}
const apiOrder = computed(() =>
  sortBy.value[0]?.key === "recordTime" && sortBy.value[0].order === "asc"
    ? "asc"
    : "desc",
);
watch(apiOrder, () => {
  if (res.value?.serverPaged) fetchPage(1);
});
watch(sortBy, () => {
  if (!res.value?.serverPaged) page.value = 1;
});
const sortValue = (r: DLTHistoryResponse, key: string): SortValue => {
  switch (key) {
    case "recordTime":
    case "receiveTime":
    case "sentTime":
      return timeValue(r[key]);
    default:
      return r[key as keyof DLTHistoryResponse] as SortValue;
  }
};

const rows = computed(() => {
  if (!res.value) return [];
  if (res.value.serverPaged)
    return sortRows(res.value.items, sortBy.value, sortValue);
  const start = (page.value - 1) * pageSize.value;
  return sortRows(allRows.value, sortBy.value, sortValue).slice(
    start,
    start + pageSize.value,
  );
});
const total = computed(() => res.value?.total ?? 0);
/** Without a total, a full page means there may be one more */
const pageCount = computed(() => {
  const r = res.value;
  if (r?.serverPaged && !r.hasTotal)
    return page.value + (r.items.length >= pageSize.value ? 1 : 0);
  return Math.max(1, Math.ceil(total.value / pageSize.value));
});

// Counts over the whole range: from the API, or counted here when every row is loaded
const summary = computed<DLTHistorySummary | undefined>(() => {
  if (res.value?.summary) return res.value.summary;
  if (!res.value || res.value.serverPaged) return undefined;
  const n = (s: string) =>
    allRows.value.filter((r) => dltStatus(r.sentStatus) === s).length;
  return { sent: n("sent"), failed: n("failed"), notSent: n("notSent") };
});
const summaryChips = computed(() =>
  (["sent", "failed", "notSent"] as const)
    .filter((k) => summary.value?.[k] != null)
    .map((k) => ({
      key: k,
      // "Failed" is red only when there are some
      tone: (k === "failed" && !summary.value![k]
        ? "neutral"
        : DLT_STATUS[k]) as BadgeTone,
      text: t(`dltHistory.status.${k}`),
      n: summary.value![k]!,
    })),
);

// ---- Header: the searched device and its DLT line
const device = computed(() =>
  devices.value.find((d) => d.mId === applied.value?.mId),
);
const line = computed(() => {
  const r = rows.value[0];
  return r?.proxyCode ? `${r.proxyCode} #${r.tmId}` : "";
});

/** receiveTime − recordTime in seconds; null when either time is missing */
function receiveDelay(r: DLTHistoryResponse) {
  if (!r.receiveTime || !r.recordTime) return null;
  const a = dayjs(r.recordTime);
  const b = dayjs(r.receiveTime);
  return a.isValid() && b.isValid() ? b.diff(a, "millisecond") / 1000 : null;
}

/** "+2 s" from recordTime; "" when either time is missing */
function sinceRecord(r: DLTHistoryResponse, value: string | null | undefined) {
  if (!value || !r.recordTime) return "";
  const a = dayjs(r.recordTime);
  const b = dayjs(value);
  if (!a.isValid() || !b.isValid()) return "";
  return diffText(Math.round(b.diff(a, "millisecond") / 1000));
}

// ---- Detail drawer
const drawer = ref(false);
const selected = ref<DLTHistoryResponse>();
function openRow(r: DLTHistoryResponse) {
  selected.value = r;
  drawer.value = true;
}
/** Row identity for the table (rows have no guaranteed unique field) */
const rowIds = new WeakMap<DLTHistoryResponse, number>();
let nextRowId = 0;
function rowKey(r: DLTHistoryResponse) {
  let id = rowIds.get(r);
  if (id == null) rowIds.set(r, (id = ++nextRowId));
  return id;
}
const selectedKey = computed(() =>
  drawer.value && selected.value ? rowKey(selected.value) : undefined,
);
const tableHeaders = computed(() =>
  headers.map((h) => ({ ...h, title: tr(h.title) })),
);
/** Server mode needs a length: without a total, enough for the pages known */
const tableLength = computed(() => pageCount.value * pageSize.value);

/** Safety stop for the export loop (2,000 × 500 = 1,000,000 rows) */
const MAX_EXPORT_PAGES = 500;

// ---- Export the whole range, oldest first: order asc, pageSize 2000, page by
// page until total is reached or a page comes back short (no total in the response)
const exporting = ref(false);
async function exportExcel() {
  const f = applied.value;
  if (!f || !res.value) return;
  exporting.value = true;
  try {
    let all: DLTHistoryResponse[] | undefined;
    if (!res.value.serverPaged) all = [...allRows.value].reverse();
    else {
      all = await run(async () => {
        const out: DLTHistoryResponse[] = [];
        for (let p = 1; p <= MAX_EXPORT_PAGES; p++) {
          const r = await deviceApi.dltHistory({
            ...f,
            page: p,
            pageSize: DLT_MAX_PAGE_SIZE,
            order: "asc",
          });
          out.push(...r.items);
          // The API may cap pageSize lower than asked; trust what it says
          const size = Math.min(r.pageSize || DLT_MAX_PAGE_SIZE, DLT_MAX_PAGE_SIZE);
          if (r.items.length < size) break;
          if (r.hasTotal && out.length >= r.total) break;
        }
        return out;
      });
    }
    if (!all?.length) return;
    const rows = all as unknown as Record<string, unknown>[];
    await downloadExcel(
      `${menuItem.value?.name ?? "dlt-history"}-${device.value?.serialNo ?? f.mId}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
      exportColumns(
        exportHeaders.map((h) => ({ ...h, title: tr(h.title) })),
        rows,
      ),
      rows,
      // Same receive-delay highlight as the table (5–10 / 10–30 / > 30 min)
      {
        rowColor: (r) =>
          receiveDelayFill(receiveDelay(r as unknown as DLTHistoryResponse)),
      },
    );
  } finally {
    exporting.value = false;
  }
}

onMounted(async () => {
  devices.value = (await run(deviceApi.dltHistoryInfo))?.device ?? [];
});

// ?mId=... (e.g. from Device Last Status) selects that device and searches the default range.
// Watched, not read once, because the page is kept alive between visits.
const route = useRoute();
watch(
  () => route.query.mId,
  (v) => {
    const id = Number(v);
    if (typeof v !== "string" || !v || !Number.isFinite(id)) return;
    mId.value = id;
    setQuick("1h");
    search();
  },
  { immediate: true },
);
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("dltHistory.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <BaseCard :label="t('common.search')">
      <div class="search-card">
        <div class="search-row">
          <FormField :label="t('dltHistory.device')" required class="search-row__device">
            <v-autocomplete
              v-model="mId"
              :items="devices"
              :item-title="(d: ProxyList) => `${d.serialNo} - ${d.plateNo}`"
              item-value="mId"
              :placeholder="t('dltHistory.devicePlaceholder')"
              class="gw-field device-field"
              variant="outlined"
              density="compact"
              hide-details
            />
          </FormField>
          <DateRangeFields
            v-model:from="from"
            v-model:to="to"
            :max-hours="MAX_RANGE_HOURS"
            stacked
          />
        </div>

        <div class="search-row search-row--end">
          <FormField :label="t('dltHistory.quick')" class="search-row__fixed" group>
            <SegmentedFilter
              v-model="quickModel"
              :options="quickOptions"
              :label="t('dltHistory.quick')"
            />
          </FormField>
          <FormField :label="t('dltHistory.pageSize')" class="search-row__size">
            <v-select
              v-model="pageSize"
              :items="DLT_PAGE_SIZES"
              class="gw-field"
              variant="outlined"
              density="compact"
              hide-details
            />
          </FormField>
          <BaseButton
            variant="primary"
            :loading="loading && !exporting"
            :disabled="!valid"
            @click="search"
          >
            {{ t("common.search") }}
          </BaseButton>
        </div>

        <NoticeBox v-if="tooLong" tone="danger">
          {{ t("dltHistory.rangeTooLong", { hours: MAX_RANGE_HOURS }) }}
        </NoticeBox>
        <p class="gw-footnote api-note">{{ t("dltHistory.hint") }}</p>
      </div>
    </BaseCard>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <div class="result-head">
          <div v-if="applied" class="result-head__device">
            <span class="font-mono serial">{{
              device?.serialNo ?? `mId ${applied.mId}`
            }}</span>
            <span v-if="device?.plateNo">{{ device.plateNo }}</span>
            <StatusBadge
              v-if="device?.categoryId"
              :tone="device.categoryId === 'FEL' ? 'primary' : 'purple'"
              class="font-mono"
            >
              {{ device.categoryId }}
            </StatusBadge>
            <span v-if="device?.gpsModelName" class="muted">{{
              device.gpsModelName
            }}</span>
            <span v-if="line" class="muted">→ {{ line }}</span>
          </div>
          <div v-if="res" class="result-head__totals">
            <i18n-t
              v-if="res.hasTotal || !res.serverPaged"
              keypath="dltHistory.rangeTotal"
              scope="global"
              tag="span"
            >
              <template #n
                ><strong class="total">{{ total.toLocaleString() }}</strong></template
              >
            </i18n-t>
            <StatusBadge v-for="c in summaryChips" :key="c.key" :tone="c.tone">
              {{ c.text }} {{ c.n.toLocaleString() }}
            </StatusBadge>
          </div>
          <div v-else class="result-head__totals">
            {{ t("dltHistory.notSearched") }}
          </div>
        </div>
        <BaseButton
          v-if="can('export')"
          data-tour="export"
          size="xs"
          :loading="exporting"
          :disabled="!rows.length"
          @click="exportExcel"
        >
          {{ t("dltHistory.exportAll") }}
        </BaseButton>
      </template>

      <div v-if="error" class="alerts">
        <NoticeBox tone="danger">{{ error }}</NoticeBox>
      </div>

      <!-- Server mode: sorting and paging are done above -->
      <DataTable
        :row-class="(r: DLTHistoryResponse) => delayRowClass(receiveDelay(r))"
        :sort-by="sortBy"
        :page="page"
        :items-per-page="pageSize"
        :headers="tableHeaders"
        :items="rows"
        :items-length="tableLength"
        :item-value="rowKey"
        :selected="selectedKey"
        :loading="loading && !exporting"
        :no-data-text="res ? t('dltHistory.noData') : t('dltHistory.notSearched')"
        :min-width="1100"
        small-headers
        class="rows"
        @update:sort-by="onSort"
        @update:page="goTo"
      >
        <template #footer-info>
          <template v-if="!res">{{ t("dltHistory.notSearched") }}</template>
          <template v-else-if="!rows.length">{{ t("dltHistory.emptyRange") }}</template>
          <template v-else>{{
            t("dltHistory.page", { page, pages: pageCount, size: pageSize })
          }}</template>
        </template>
        <template #item.recordTime="{ value }">
          <span class="cell-main font-mono nowrap">{{ dateOnly(value) }}</span>
          <span class="cell-sub font-mono nowrap">{{ timeMs(value) }}</span>
        </template>
        <template #item.receiveTime="{ item, value }">
          <template v-if="value">
            <span class="cell-main font-mono nowrap">{{ timeMs(value) }}</span>
            <!-- Late (5–10 / 10–30 / > 30 min): the badge also tints the row, as in the Excel export -->
            <span
              v-if="receiveDelayColor(receiveDelay(item))"
              :class="['delay', `delay--${receiveDelayColor(receiveDelay(item))}`, 'font-mono']"
            >
              {{ sinceRecord(item, value) }}
            </span>
            <span v-else class="cell-sub font-mono nowrap">{{
              sinceRecord(item, value)
            }}</span>
          </template>
          <span v-else class="muted">—</span>
        </template>
        <template #item.sentTime="{ item, value }">
          <template v-if="value">
            <span class="cell-main font-mono nowrap">{{ timeMs(value) }}</span>
            <span class="cell-sub font-mono nowrap">{{
              sinceRecord(item, value)
            }}</span>
          </template>
          <span v-else class="muted">—</span>
        </template>
        <template #item.typeLocation="{ value }">
          <span class="cell-main font-mono">{{ orDash(value) }}</span>
        </template>
        <template #item.unitId="{ value }">
          <span class="font-mono unit">{{ orDash(value) }}</span>
        </template>
        <template #item.driverId="{ value }">
          <span v-if="value?.trim()" class="cell-main font-mono">{{ value }}</span>
          <span v-else class="muted">—</span>
        </template>
        <template #item.speed="{ value }">
          <span class="nowrap tabular">{{
            value == null ? "—" : t("dltHistory.kmh", { n: value })
          }}</span>
        </template>
        <template #item.sentStatus="{ value }">
          <StatusBadge :tone="DLT_STATUS[dltStatus(value)]">
            {{
              dltStatus(value) === "other"
                ? value
                : t(`dltHistory.status.${dltStatus(value)}`)
            }}
          </StatusBadge>
        </template>
        <template #item.view="{ item }">
          <BaseButton
            size="xs"
            :aria-label="t('dltHistory.viewTitle')"
            @click="openRow(item)"
          >
            {{ t("lastStatus.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <p class="gw-footnote">{{ t("dltHistory.footnote") }}</p>

    <DltHistoryDrawer v-model="drawer" :row="selected" />
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.search-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.search-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--gw-space-3);
}
.search-row--end {
  align-items: flex-end;
}
.search-row__device {
  flex: 2 1 280px;
}
.search-row :deep(.gw-date-range__field) {
  flex: 1 1 190px;
}
.search-row__fixed {
  flex: none;
}
.search-row__size {
  flex: none;
  width: 110px;
}
.device-field :deep(input) {
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-sm);
}
.api-note {
  font-size: var(--gw-font-size-2xs);
}
.result-head {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-1);
  min-width: 0;
}
.result-head__device {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
  font-size: var(--gw-font-size-sm);
}
.result-head__totals {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.serial {
  font-weight: 600;
}
.total {
  color: var(--gw-text);
}
.alerts {
  padding: var(--gw-space-3) var(--gw-space-4) 0;
}
.muted {
  color: var(--gw-text-3);
}
.cell-main {
  display: block;
  font-size: var(--gw-font-size-xs);
}
.cell-sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.unit {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}
.nowrap {
  white-space: nowrap;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
/* Late receive: colored delay text in the cell; the row fill is the global row--delay-* (row-class) */
.delay {
  display: inline-block;
  margin-top: 2px;
  padding: 0 var(--gw-space-2);
  border-radius: var(--gw-radius-pill);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  white-space: nowrap;
}
.delay--caution {
  color: var(--gw-warning-accent);
}
.delay--warning {
  color: var(--gw-badge-warning-fg);
}
.delay--error {
  color: var(--gw-danger);
}
</style>
