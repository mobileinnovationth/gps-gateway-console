<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  type DestinationSelect,
  type DeviceProxyHistoryResponse,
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
import StatCard from "@/components/ui/StatCard.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { tr } from "@/i18n";
import {
  defaultRange,
  downloadExcel,
  exportColumns,
  MAX_RANGE_HOURS,
  orDash,
  rangeHours,
  toApiDate,
  todayRange,
} from "@/utils/format";
import {
  sortRows,
  timeValue,
  type SortItem,
  type SortValue,
} from "@/utils/sort";
import { dateOnly, durationText, timeMs } from "./lastStatus";
import { delayRowClass, receiveDelayColor, receiveDelayFill } from "./dlt";
import ProxyHistoryDrawer from "./ProxyHistoryDrawer.vue";
import {
  driverOf,
  PROXY_SEND_TONE,
  PROXY_SLOW_SEC,
  receiveDelay,
  sendDelay,
  sendState,
  type ProxySendState,
} from "./proxyHistory";

const headers = [
  { title: "recordTime", key: "recordTime" },
  { title: "proxyHistory.col.destination", key: "destination" },
  { title: "proxyHistory.col.type", key: "typeLocation" },
  { title: "proxyHistory.col.driver", key: "driverId" },
  { title: "proxyHistory.col.receiveTime", key: "receiveTime" },
  { title: "proxyHistory.col.sentTime", key: "sentTime" },
  { title: "proxyHistory.col.delay", key: "delay" },
  { title: "col.status", key: "state" },
  { title: "", key: "view", align: "end" as const, sortable: false },
];

type Quick = "1h" | "6h" | "24h" | "custom";
const QUICK_HOURS: Record<Exclude<Quick, "custom">, number> = {
  "1h": 1,
  "6h": 6,
  "24h": 24,
};
const PAGE_SIZE = 50;

const { t } = useI18n();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();
const route = useRoute();
const heading = usePageHeading();

const destinations = ref<DestinationSelect[]>([]);
const devices = ref<ProxyList[]>([]);
const tmId = ref<number>();
const mId = ref<number>();
const [from, to] = defaultRange(1).map((v) => ref(v));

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
watch([from, to], ([f, e]) => {
  if (f !== quickRange[0] || e !== quickRange[1]) quick.value = "custom";
});
const quickModel = computed({ get: () => quick.value, set: setQuick });
const quickOptions = computed(() => [
  { value: "1h" as Quick, label: t("proxyHistory.hours", { n: 1 }) },
  { value: "6h" as Quick, label: t("proxyHistory.hours", { n: 6 }) },
  { value: "24h" as Quick, label: t("proxyHistory.hours", { n: 24 }) },
  { value: "custom" as Quick, label: t("proxyHistory.custom") },
]);

const tooLong = computed(
  () =>
    !!from.value &&
    !!to.value &&
    rangeHours(from.value, to.value) > MAX_RANGE_HOURS,
);
const valid = computed(
  () =>
    tmId.value != null &&
    mId.value != null &&
    !!from.value &&
    !!to.value &&
    !tooLong.value,
);

// ---- Search: rows newest first, each with its state / delay / driver worked out once
type Row = DeviceProxyHistoryResponse & {
  /** Row key (position in the API list); identifies the row open in the drawer */
  uid: number;
  state: ProxySendState;
  delay: number | null;
  /** receiveTime − recordTime (s), drives the row highlight */
  recvDelay: number | null;
  driver: string;
};
const applied = ref<{ mId: number; tmId: number }>();
/** data[] as the API sent it (newest first); exported unchanged */
const apiRows = ref<DeviceProxyHistoryResponse[]>([]);
const allRows = ref<Row[]>([]);
const searched = ref(false);

async function load() {
  if (tmId.value == null || mId.value == null) {
    error.value = t("monitoring.selectDestinationDevice");
    return;
  }
  if (rangeHours(from.value, to.value) > MAX_RANGE_HOURS) {
    error.value = t("monitoring.rangeTooLong", { hours: MAX_RANGE_HOURS });
    return;
  }
  const body = {
    tmId: tmId.value,
    mId: mId.value,
    start: toApiDate(from.value),
    end: toApiDate(to.value),
  };
  const res = await run(() => deviceApi.proxyHistory(body));
  if (!res) return;
  applied.value = { mId: body.mId, tmId: body.tmId };
  apiRows.value = [...res].sort(
    (a, b) => dayjs(b.recordTime).valueOf() - dayjs(a.recordTime).valueOf(),
  );
  allRows.value = apiRows.value.map((r, i) => ({
    ...r,
    uid: i,
    state: sendState(r),
    delay: sendDelay(r),
    recvDelay: receiveDelay(r),
    driver: driverOf(r),
  }));
  filter.value = "all";
  page.value = 1;
  searched.value = true;
}

// ---- Summary cards; a card filters the table
type Filter = "all" | ProxySendState;
const filter = ref<Filter>("all");
const count = (s: ProxySendState) =>
  allRows.value.filter((r) => r.state === s).length;
const avgSent = computed(() => {
  const d = allRows.value
    .filter((r) => (r.state === "sent" || r.state === "slow") && r.delay != null)
    .map((r) => r.delay!);
  return d.length ? d.reduce((a, b) => a + b, 0) / d.length : null;
});
/** Number color per card, as in the design (failed = red; StatCard has no danger tone) */
type CardTone = "default" | "success" | "warning" | "danger";
const cards = computed(() => [
  {
    key: "all" as const,
    label: t("proxyHistory.card.all"),
    n: allRows.value.length,
    sub: t("proxyHistory.card.allSub"),
    tone: "default" as CardTone,
  },
  {
    key: "sent" as const,
    label: t("proxyHistory.state.sent"),
    n: count("sent"),
    sub:
      avgSent.value == null
        ? "—"
        : t("proxyHistory.card.avg", { t: durationText(avgSent.value) }),
    tone: "success" as CardTone,
  },
  {
    key: "slow" as const,
    label: t("proxyHistory.state.slow"),
    n: count("slow"),
    sub: t("proxyHistory.card.slowSub", { n: PROXY_SLOW_SEC }),
    tone: "warning" as CardTone,
  },
  {
    key: "failed" as const,
    label: t("proxyHistory.state.failed"),
    n: count("failed"),
    sub: "sentStatus = 2",
    tone: "danger" as CardTone,
  },
  {
    key: "notSent" as const,
    label: t("proxyHistory.state.notSent"),
    n: count("notSent"),
    sub: t("proxyHistory.card.notSentSub"),
    tone: "default" as CardTone,
  },
]);

const filtered = computed(() =>
  filter.value === "all"
    ? allRows.value
    : allRows.value.filter((r) => r.state === filter.value),
);
function setFilter(k: Filter) {
  filter.value = filter.value === k ? "all" : k;
  page.value = 1;
}

// ---- Paging on the page (the API returns the whole range)
const page = ref(1);
// ---- Column sort over the whole filtered list, before paging
const sortBy = ref<SortItem[]>([]);
watch(sortBy, () => (page.value = 1));
const sortValue = (r: Row, key: string): SortValue => {
  switch (key) {
    case "recordTime":
    case "receiveTime":
    case "sentTime":
      return timeValue(r[key]);
    case "destination":
      return `${r.proxyCode} #${r.tmId}`;
    case "driverId":
      return r.driver;
    case "delay":
      return r.delay;
    case "state":
      return t(`proxyHistory.state.${r.state}`);
    default:
      return r[key as keyof Row] as SortValue;
  }
};
const sorted = computed(() => sortRows(filtered.value, sortBy.value, sortValue));
const rows = computed(() =>
  sorted.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
);
const tableHeaders = computed(() =>
  headers.map((h) => ({ ...h, title: tr(h.title) })),
);

// ---- Header line: the searched device
const device = computed(() =>
  devices.value.find((d) => d.mId === applied.value?.mId),
);
const destinationOf = (id: number) =>
  destinations.value.find((d) => d.tmId === id);
const destinationTitle = (d: DestinationSelect) =>
  [d.name || d.proxyCode, `#${d.tmId}`].join(" · ");
const deviceTitle = (d: ProxyList) =>
  d.plateNo ? `${d.serialNo} · ${d.plateNo}` : d.serialNo;
/** Typing matches serialNo, plate or mId (as the placeholder says) */
const deviceFilter = (_value: string, query: string, item?: { raw: ProxyList }) => {
  const q = query.trim().toLowerCase();
  const d = item?.raw;
  if (!q || !d) return true;
  return [d.serialNo, d.plateNo, String(d.mId)].some((v) =>
    (v ?? "").toLowerCase().includes(q),
  );
};

// ---- Detail drawer
const drawer = ref(false);
const selected = ref<Row>();
function openRow(r: Row) {
  selected.value = r;
  drawer.value = true;
}
const selectedId = computed(() =>
  drawer.value ? selected.value?.uid : undefined,
);
/** Receive-delay band of a row (5–10 / 10–30 / > 30 min), same as the Excel export */
const DELAY_TONE = {
  caution: "warning",
  warning: "warning",
  error: "danger",
} as const;
const delayBand = (r: Row) =>
  receiveDelayColor(r.recvDelay) as keyof typeof DELAY_TONE | undefined;

// ---- Export the API data[] as is (every field, titled by its key, in API order), oldest first
async function exportExcel() {
  if (!apiRows.value.length) return;
  const out = [...apiRows.value].reverse() as unknown as Record<string, unknown>[];
  await downloadExcel(
    `${menuItem.value?.name ?? "proxy-history"}-${device.value?.serialNo ?? applied.value?.mId}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
    exportColumns([], out),
    out,
    // Receive delay highlight, same bands as the table (5–10 / 10–30 / > 30 min)
    {
      rowColor: (r) =>
        receiveDelayFill(
          receiveDelay(r as unknown as DeviceProxyHistoryResponse),
        ),
    },
  );
}

onMounted(async () => {
  const info = await run(deviceApi.proxyHistoryInfo);
  destinations.value = info?.destination ?? [];
  devices.value = info?.device ?? [];
  applyQuery();
});

// Preselect from a link (?mId=&tmId=, e.g. from Proxy Last Status) and search.
// The page is kept alive as a tab, so a later link to it is picked up too.
function applyQuery() {
  const { mId: qm, tmId: qt } = route.query;
  if (typeof qm !== "string" || typeof qt !== "string") return;
  const m = Number(qm);
  const tm = Number(qt);
  if (!devices.value.some((d) => d.mId === m)) return;
  if (!destinations.value.some((d) => d.tmId === tm)) return;
  mId.value = m;
  tmId.value = tm;
  setQuick("1h");
  if (valid.value) load();
}
watch(
  () => [route.query.mId, route.query.tmId],
  () => {
    if (devices.value.length) applyQuery();
  },
);
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("proxyHistory.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <BaseCard :label="t('common.search')">
      <div class="search">
        <div class="search__row">
          <FormField :label="t('proxyHistory.device')" required class="search__device">
            <v-autocomplete
              v-model="mId"
              :items="devices"
              :item-title="deviceTitle"
              item-value="mId"
              :custom-filter="deviceFilter"
              :placeholder="t('proxyHistory.devicePlaceholder')"
              class="gw-field mono-input"
              variant="outlined"
              density="compact"
              hide-details
            />
          </FormField>
          <FormField :label="t('proxyHistory.destination')" class="search__dest">
            <v-select
              v-model="tmId"
              :items="destinations"
              :item-title="destinationTitle"
              item-value="tmId"
              :placeholder="t('proxyHistory.destinationPlaceholder')"
              class="gw-field"
              variant="outlined"
              density="compact"
              hide-details
            />
          </FormField>
        </div>

        <div class="search__row">
          <DateRangeFields
            v-model:from="from"
            v-model:to="to"
            :max-hours="MAX_RANGE_HOURS"
            stacked
          />
          <div class="quick">
            <span class="quick__label" aria-hidden="true">{{ t("proxyHistory.quick") }}</span>
            <SegmentedFilter
              v-model="quickModel"
              :options="quickOptions"
              :label="t('proxyHistory.quick')"
            />
          </div>
          <BaseButton
            variant="primary"
            :loading="loading"
            :disabled="!valid"
            @click="load"
          >
            {{ t("common.search") }}
          </BaseButton>
        </div>

        <NoticeBox v-if="tooLong" tone="danger">
          {{ t("proxyHistory.rangeTooLong", { hours: MAX_RANGE_HOURS }) }}
        </NoticeBox>

        <p class="gw-footnote">{{ t("proxyHistory.hint") }}</p>
      </div>
    </BaseCard>

    <div role="group" :aria-label="t('proxyHistory.summary')" class="stats">
      <StatCard
        v-for="c in cards"
        :key="c.key"
        :label="c.label"
        :value="searched ? c.n : '—'"
        :sub="c.sub"
        :tone="c.tone"
        :pressed="filter === c.key"
        :disabled="!searched"
        large
        @click="setFilter(c.key)"
      />
    </div>

    <BaseCard :label="t('common.results')" flush class="results">
      <template #header>
        <span v-if="searched">
          <i18n-t keypath="proxyHistory.showing" scope="global" tag="span">
            <template #n><strong>{{ filtered.length.toLocaleString() }}</strong></template>
            <template #total>{{ allRows.length.toLocaleString() }}</template>
          </i18n-t>
          <span v-if="device" class="muted"> · {{ device.serialNo }} · {{ orDash(device.plateNo) }}</span>
        </span>
        <span v-else class="muted">{{ t("proxyHistory.notSearched") }}</span>
        <BaseButton
          v-if="can('export')"
          data-tour="export"
          size="xs"
          icon="mdi-microsoft-excel"
          :disabled="!allRows.length"
          @click="exportExcel"
        >
          {{ t("common.exportExcel") }}
        </BaseButton>
      </template>

      <div v-if="error" class="alerts">
        <NoticeBox tone="danger">{{ error }}</NoticeBox>
      </div>

      <!-- Server mode: sorting and paging are done above over the whole list -->
      <DataTable
        :row-class="(r: Row) => delayRowClass(r.recvDelay)"
        v-model:sort-by="sortBy"
        v-model:page="page"
        :items-per-page="PAGE_SIZE"
        :headers="tableHeaders"
        :items="rows"
        :items-length="filtered.length"
        :item-value="(r: Row) => r.uid"
        :selected="selectedId"
        :loading="loading"
        :no-data-text="searched ? t('proxyHistory.noData') : t('proxyHistory.notSearched')"
        :min-width="1000"
        small-headers
      >
        <template #footer-info>
          {{ t("proxyHistory.page", { page, size: PAGE_SIZE }) }}
        </template>
        <template #item.recordTime="{ value }">
          <span class="nowrap tabular">{{ dateOnly(value) }}</span>
          <span class="cell-sub nowrap tabular">{{ timeMs(value) }}</span>
        </template>
        <template #item.destination="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.proxyCode }} #{{ item.tmId }}</span>
          <span
            v-if="item.tmType || destinationOf(item.tmId)?.tmType"
            class="cell-sub"
          >
            {{ item.tmType || destinationOf(item.tmId)?.tmType }}
          </span>
        </template>
        <template #item.typeLocation="{ value }">
          <span class="font-mono mono-sm">{{ orDash(value) }}</span>
        </template>
        <template #item.driverId="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.driver || "—" }}</span>
        </template>
        <template #item.receiveTime="{ item, value }">
          <span class="font-mono mono-sm nowrap">{{ value ? timeMs(value) : "—" }}</span>
          <span
            v-if="delayBand(item as Row)"
            :class="['band', `band--${delayBand(item as Row)}`]"
          >
            <StatusBadge :tone="DELAY_TONE[delayBand(item as Row)!]">
              +{{ durationText(item.recvDelay!) }}
            </StatusBadge>
          </span>
        </template>
        <template #item.sentTime="{ value }">
          <span class="font-mono mono-sm nowrap">{{ value ? timeMs(value) : "—" }}</span>
        </template>
        <template #item.delay="{ item }">
          <span v-if="item.delay == null" class="muted-2 mono-sm">—</span>
          <StatusBadge v-else-if="item.delay > PROXY_SLOW_SEC" tone="warning" class="nowrap">
            {{ durationText(item.delay) }}
          </StatusBadge>
          <span v-else class="muted-2 mono-sm nowrap">{{ durationText(item.delay) }}</span>
        </template>
        <template #item.state="{ item }">
          <StatusBadge :tone="PROXY_SEND_TONE[(item as Row).state]" class="nowrap">
            {{ t(`proxyHistory.state.${item.state}`) }}
          </StatusBadge>
        </template>
        <template #item.view="{ item }">
          <BaseButton
            size="xs"
            :aria-label="`${t('proxyHistory.view')} ${item.proxyCode} #${item.tmId} ${item.recordTime}`"
            @click="openRow(item as Row)"
          >
            {{ t("proxyHistory.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <p class="gw-footnote">{{ t("proxyHistory.footnote") }}</p>

    <ProxyHistoryDrawer v-model="drawer" :row="selected" />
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
.search__device {
  flex: 2 1 280px;
}
.search__dest {
  flex: 1 1 240px;
}
.search__row :deep(.gw-date-range__field) {
  flex: 1 1 190px;
}
.mono-input :deep(input) {
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-sm);
}
.quick {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.quick__label {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: var(--gw-space-3);
}
.alerts {
  padding: var(--gw-space-3) var(--gw-space-4) 0;
}
.band {
  display: block;
  margin-top: var(--gw-space-1);
}
.muted {
  color: var(--gw-text-3);
}
.muted-2 {
  color: var(--gw-text-2);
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
</style>
