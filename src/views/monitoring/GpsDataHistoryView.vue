<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  providerApi,
  type Category,
  type HistoryDevice,
  type ProviderSourceError,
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
  defaultRange,
  downloadExcel,
  exportColumns,
  MAX_RANGE_HOURS,
  rangeHours,
  toApiDate,
  todayRange,
} from "@/utils/format";
import GpsDataHistoryDrawer from "./GpsDataHistoryDrawer.vue";
import {
  driverText,
  num,
  receiveDelay,
  str,
  typeTone,
  type GpsItem,
} from "./gpsHistory";
import { delayRowClass, receiveDelayColor, receiveDelayFill } from "./dlt";
import { dateOnly, durationText, timeMs } from "./lastStatus";

/** Sort values: numbers compare as numbers, blanks always last */
const byNum = (a: unknown, b: unknown) =>
  (num(a) ?? Infinity) - (num(b) ?? Infinity);
const byText = (a: unknown, b: unknown) =>
  !str(a) ? 1 : !str(b) ? -1 : str(a).localeCompare(str(b), "th", { numeric: true });

/** FEL rows have event_code + driver card (track1 / track2); FEP rows ClassNumberChar + track3 */
const columns = (fep: boolean) =>
  [
    {
      title: "recordTime",
      key: "recordTime",
      sort: (a: unknown, b: unknown) =>
        dayjs(str(a)).valueOf() - dayjs(str(b)).valueOf(),
    },
    { title: "record_no", key: "record_no", sort: byNum },
    {
      title: fep ? "gpsHistory.col.typeFep" : "gpsHistory.col.type",
      key: "type_data",
      sort: byText,
    },
    {
      title: "gpsHistory.col.position",
      key: "position",
      value: (r: GpsItem) => (hasPosition(r) ? `${coord(r.lat)}, ${coord(r.lon)}` : ""),
      sort: byText,
    },
    { title: "gpsHistory.col.speed", key: "speed", sort: byNum },
    { title: "gpsHistory.col.engine", key: "engine_status", sort: byNum },
    { title: "gpsHistory.col.mileage", key: "mileage", sort: byNum },
    {
      title: fep ? "gpsHistory.col.card" : "gpsHistory.col.driver",
      key: "driver",
      value: (r: GpsItem) => driverOf(r),
      sort: byText,
    },
    {
      title: "gpsHistory.col.delay",
      key: "delay",
      value: (r: GpsItem) => receiveDelay(r),
      sort: byNum,
    },
    { title: "", key: "view", align: "end" as const, sortable: false },
  ].map((h) => ({ sortable: true, ...h, title: tr(h.title) }));

type Quick = "1h" | "6h" | "24h" | "custom";
const QUICK_HOURS: Record<Exclude<Quick, "custom">, number> = {
  "1h": 1,
  "6h": 6,
  "24h": 24,
};
const PAGE_SIZE = 100;

const { t } = useI18n();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

const categories = ref<Category[]>([]);
const sourceErrors = ref<ProviderSourceError[]>([]);
const categoryId = ref<string>();
const device = ref<HistoryDevice>();
const [from, to] = defaultRange(1).map((v) => ref(v));

// ---- Categories (deleted ones hidden); each holds FEL (Lite) and/or FEP (Pro) devices
const activeCategories = computed(() =>
  categories.value.filter((c) => !c.deleted),
);
const devicesOf = (c?: Category): HistoryDevice[] => [
  ...(c?.FEL ?? []),
  ...(c?.FEP ?? []),
];
const category = computed(() =>
  categories.value.find((c) => c.categoryId === categoryId.value),
);
const devices = computed(() => devicesOf(category.value));
/** equipmentType box only for categories with FEL devices */
const hasFel = computed(() => !!category.value?.FEL?.length);
watch(categoryId, () => (device.value = undefined));

const categoryOptions = computed(() =>
  activeCategories.value.map((c) => ({
    value: c.categoryId,
    label: `${c.categoryName} (${c.categoryId}) · ${devicesOf(c).length.toLocaleString()}`,
  })),
);
const categoryModel = computed({
  get: () => categoryId.value ?? "",
  set: (v: string) => (categoryId.value = v),
});

/** FEL devices have an equipmentType; FEP devices only a serial */
const equipmentOf = (d?: HistoryDevice) =>
  d && "equipmentType" in d ? d.equipmentType : "";
const plateOf = (d?: HistoryDevice) =>
  d && "dltPlateNo" in d ? d.dltPlateNo : "";
const deviceTitle = (d: HistoryDevice) =>
  [d.serialNumber, plateOf(d)].filter(Boolean).join(" · ");
/** Second line of a device option: "plate · equipmentType · deviceID x" (FEL) or "FE Pro" (FEP) */
const deviceSub = (d: HistoryDevice) =>
  "deviceID" in d
    ? [plateOf(d) || t("gpsHistory.noPlate"), d.equipmentType, `deviceID ${d.deviceID}`]
        .filter(Boolean)
        .join(" · ")
    : t("gpsHistory.fePro");
/** Header line: "serial · plate · equipmentType" (FEL) or "serial · FE Pro" (FEP) */
const deviceInfo = (d: HistoryDevice) =>
  (equipmentOf(d)
    ? [d.serialNumber, plateOf(d), equipmentOf(d)]
    : [d.serialNumber, t("gpsHistory.fePro")]
  )
    .filter(Boolean)
    .join(" · ");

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
const quickOptions = computed(() => [
  ...(Object.keys(QUICK_HOURS) as Exclude<Quick, "custom">[]).map((k) => ({
    value: k as Quick,
    label: t("gpsHistory.hours", { n: QUICK_HOURS[k] }),
  })),
  { value: "custom" as Quick, label: t("gpsHistory.custom") },
]);
const quickModel = computed({ get: () => quick.value, set: setQuick });

const tooLong = computed(
  () =>
    !!from.value &&
    !!to.value &&
    rangeHours(from.value, to.value) > MAX_RANGE_HOURS,
);
const valid = computed(
  () =>
    !!categoryId.value &&
    !!device.value &&
    !!from.value &&
    !!to.value &&
    !tooLong.value,
);

// ---- Search: items as the API sent them, newest first
const items = ref<GpsItem[]>([]);
const searched = ref<HistoryDevice>();
const isFep = computed(() => !!searched.value && !equipmentOf(searched.value));
const headers = computed(() => columns(isFep.value));
/** Row ids for the table (the raw items have no unique key) */
let rowIds = new WeakMap<GpsItem, number>();
const rowId = (r: GpsItem) => rowIds.get(r);

async function load() {
  if (!categoryId.value || !device.value) {
    error.value = t("monitoring.selectProviderDevice");
    return;
  }
  if (rangeHours(from.value, to.value) > MAX_RANGE_HOURS) {
    error.value = t("monitoring.rangeTooLong", { hours: MAX_RANGE_HOURS });
    return;
  }
  const d = device.value;
  const res = await run(() =>
    providerApi.history({
      categoryId: categoryId.value!,
      // FEP devices only have a serial
      equipmentType: equipmentOf(d) || undefined,
      serialNumber: d.serialNumber,
      start: toApiDate(from.value),
      end: toApiDate(to.value),
    }),
  );
  if (!res) return;
  const sorted = [...(res.items ?? [])].sort(
    (a, b) =>
      dayjs(str(b.recordTime)).valueOf() - dayjs(str(a.recordTime)).valueOf(),
  );
  rowIds = new WeakMap(sorted.map((r, i) => [r, i]));
  items.value = sorted;
  searched.value = d;
  typeFilter.value = "all";
  page.value = 1;
}

// ---- type_data filter
const typeFilter = ref("all");
const typeOptions = computed(() => {
  const counts = new Map<string, number>();
  for (const r of items.value) {
    const k = str(r.type_data) || "-";
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [
    {
      title: `${t("gpsHistory.allTypes")} (${items.value.length})`,
      value: "all",
    },
    ...[...counts].map(([k, n]) => ({ title: `${k} (${n})`, value: k })),
  ];
});
const filtered = computed(() =>
  typeFilter.value === "all"
    ? items.value
    : items.value.filter((r) => (str(r.type_data) || "-") === typeFilter.value),
);
watch(typeFilter, () => (page.value = 1));

// ---- Paging on the page (the API returns the whole range)
const page = ref(1);
const pageSize = ref(PAGE_SIZE);
// Column sort: the table sorts the whole filtered list, then shows `page`
const sortBy = ref<{ key: string; order?: "asc" | "desc" | boolean }[]>([]);
watch(sortBy, () => (page.value = 1));

// ---- Cell text
const coord = (v: unknown) => num(v)?.toFixed(5) ?? "";
const mapsUrl = (r: GpsItem) =>
  `https://www.google.com/maps?q=${num(r.lat)},${num(r.lon)}`;
const hasPosition = (r: GpsItem) => num(r.lat) != null && num(r.lon) != null;
const driverOf = (r: GpsItem) =>
  isFep.value
    ? str(r.track3)
    : driverText(r, (v) => t("gpsHistory.expires", { v }));
/** Second line under the type badge: event_code (FEL) or ClassNumberChar (FEP) */
const subCodeOf = (r: GpsItem) =>
  isFep.value ? str(r.ClassNumberChar) : str(r.event_code);
const delayOf = (r: GpsItem) => {
  const d = receiveDelay(r);
  return d == null ? "—" : durationText(d);
};
/** Receive delay band of a row (5–10 / 10–30 / > 30 min), same as the Excel export */
const delayBand = (r: GpsItem) => receiveDelayColor(receiveDelay(r));
const engineKnown = (v: unknown) =>
  typeof v === "boolean" || v === 0 || v === 1;

// ---- Detail drawer
const drawer = ref(false);
const selected = ref<GpsItem>();
function openRow(r: GpsItem) {
  selected.value = r;
  drawer.value = true;
}
const selectedId = computed(() =>
  drawer.value && selected.value ? rowId(selected.value) : undefined,
);

// ---- Export the API items as is (every field, titled by its key), oldest first
async function exportExcel() {
  if (!items.value.length) return;
  const out = [...items.value].reverse();
  await downloadExcel(
    `${menuItem.value?.name ?? "gps-data-history"}-${searched.value?.serialNumber ?? ""}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
    exportColumns([], out),
    out,
    // Receive delay highlight, same bands as DLT history (5–10 / 10–30 / > 30 min)
    { rowColor: (r) => receiveDelayFill(receiveDelay(r)) },
  );
}

onMounted(async () => {
  const res = await run(providerApi.historyInfo);
  categories.value = res?.data ?? [];
  sourceErrors.value = res?.errors ?? [];
  categoryId.value ??= activeCategories.value[0]?.categoryId;
});
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("gpsHistory.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <NoticeBox v-for="e in sourceErrors" :key="e.source" tone="warning">
      {{ t("gpsHistory.partial", { source: e.source, message: e.message }) }}
    </NoticeBox>

    <BaseCard :label="t('common.search')">
      <div class="search">
        <div class="search__row">
          <FormField :label="t('gpsHistory.category')" required class="seg-field" group>
            <SegmentedFilter
              v-model="categoryModel"
              :options="categoryOptions"
              :label="t('gpsHistory.category')"
            />
          </FormField>
          <FormField :label="t('gpsHistory.device')" required class="search__device">
            <v-autocomplete
              v-model="device"
              :items="devices"
              :item-title="deviceTitle"
              :filter-keys="['title', 'raw.deviceID']"
              :placeholder="hasFel ? t('gpsHistory.placeholderFel') : t('gpsHistory.placeholderFep')"
              return-object
              class="gw-field font-mono mono-input"
              variant="outlined"
              density="compact"
              hide-details
            >
              <template #item="{ props: itemProps, item }">
                <v-list-item v-bind="itemProps" :title="undefined">
                  <v-list-item-title class="font-mono">{{ item.raw.serialNumber }}</v-list-item-title>
                  <v-list-item-subtitle>{{ deviceSub(item.raw) }}</v-list-item-subtitle>
                </v-list-item>
              </template>
            </v-autocomplete>
          </FormField>
          <FormField v-if="hasFel" label="equipmentType" class="search__equip">
            <v-text-field
              :model-value="equipmentOf(device) || '—'"
              class="gw-field font-mono mono-input readonly-field"
              variant="outlined"
              density="compact"
              readonly
              hide-details
            />
          </FormField>
        </div>

        <div class="search__row search__row--dates">
          <DateRangeFields
            v-model:from="from"
            v-model:to="to"
            :max-hours="MAX_RANGE_HOURS"
            stacked
          />
          <FormField :label="t('gpsHistory.quick')" class="seg-field" group>
            <SegmentedFilter
              v-model="quickModel"
              :options="quickOptions"
              :label="t('gpsHistory.quick')"
            />
          </FormField>
          <div class="search__submit">
            <BaseButton
              variant="primary"
              :loading="loading"
              :disabled="!valid"
              @click="load"
            >
              {{ t("common.search") }}
            </BaseButton>
          </div>
        </div>

        <NoticeBox v-if="tooLong" tone="danger" class="range-error">
          {{ t("gpsHistory.rangeTooLong", { hours: MAX_RANGE_HOURS }) }}
        </NoticeBox>

        <p class="gw-footnote api-note">{{ t("gpsHistory.hint") }}</p>
      </div>
    </BaseCard>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <span v-if="searched">
          <i18n-t keypath="gpsHistory.rows" scope="global" tag="span">
            <template #n><strong>{{ filtered.length.toLocaleString() }}</strong></template>
          </i18n-t>
          <span class="muted"> · {{ deviceInfo(searched) }}</span>
        </span>
        <span v-else class="muted">{{ t("gpsHistory.notSearched") }}</span>
        <div class="results__actions">
          <label class="type-filter">
            <span>{{ t("gpsHistory.col.typeShort") }}</span>
            <v-select
              v-model="typeFilter"
              :items="typeOptions"
              class="gw-field gw-field--sm font-mono type-filter__select"
              variant="outlined"
              density="compact"
              hide-details
              :disabled="!items.length"
            />
          </label>
          <BaseButton
            v-if="can('export')"
            data-tour="export"
            size="xs"
            :disabled="!items.length"
            @click="exportExcel"
          >
            {{ t("common.exportExcel") }}
          </BaseButton>
        </div>
      </template>

      <div v-if="error" class="alerts">
        <NoticeBox tone="danger">{{ error }}</NoticeBox>
      </div>

      <DataTable
        :row-class="(r: GpsItem) => delayRowClass(receiveDelay(r))"
        v-model:sort-by="sortBy"
        v-model:page="page"
        v-model:items-per-page="pageSize"
        class="rows"
        :headers="headers"
        :items="filtered"
        :item-value="rowId"
        :selected="selectedId"
        :loading="loading"
        :no-data-text="searched ? t('gpsHistory.noData') : t('gpsHistory.notSearched')"
        :min-width="1100"
        small-headers
      >
        <template #footer-info>
          {{ t("gpsHistory.page", { hours: MAX_RANGE_HOURS, size: PAGE_SIZE }) }}
        </template>
        <template #item.recordTime="{ value }">
          <span class="nowrap tabular">{{ dateOnly(str(value)) }}</span>
          <span class="cell-sub nowrap tabular">{{ timeMs(str(value)) }}</span>
        </template>
        <template #item.record_no="{ value }">
          <span class="font-mono mono-sm">{{ str(value) || "—" }}</span>
        </template>
        <template #item.type_data="{ item }">
          <StatusBadge
            v-if="str(item.type_data)"
            :tone="typeTone(str(item.type_data))"
            class="font-mono"
          >
            {{ item.type_data }}
          </StatusBadge>
          <span v-else class="muted">—</span>
          <span v-if="subCodeOf(item)" class="cell-sub font-mono sub-code">{{ subCodeOf(item) }}</span>
        </template>
        <template #item.position="{ item }">
          <a
            v-if="hasPosition(item)"
            :href="mapsUrl(item)"
            target="_blank"
            rel="noopener"
            class="font-mono mono-sm nowrap"
          >
            {{ coord(item.lat) }}, {{ coord(item.lon) }}
          </a>
          <span v-else class="muted">—</span>
        </template>
        <template #item.speed="{ value }">
          <span class="nowrap">{{
            num(value) == null ? "—" : t("gpsHistory.kmh", { n: num(value) })
          }}</span>
        </template>
        <template #item.engine_status="{ value }">
          <StatusBadge v-if="engineKnown(value)" :tone="value ? 'success' : 'neutral'">
            {{ value ? t("common.on") : t("common.off") }}
          </StatusBadge>
          <span v-else class="unknown">{{ str(value) || "—" }}</span>
        </template>
        <template #item.mileage="{ value }">
          <span class="font-mono mono-sm">{{
            num(value) == null ? "—" : num(value)!.toLocaleString()
          }}</span>
        </template>
        <template #item.driver="{ item }">
          <span :class="['text-sm', { 'font-mono': isFep }]">{{ driverOf(item) || "—" }}</span>
        </template>
        <template #item.delay="{ item }">
          <span
            :class="['delay-text', 'text-sm', 'nowrap', delayBand(item) && `delay--${delayBand(item)}`]"
          >{{ delayOf(item) }}</span>
        </template>
        <template #item.view="{ item }">
          <BaseButton
            size="xs"
            :aria-label="t('gpsHistory.viewTitle')"
            :title="t('gpsHistory.viewTitle')"
            @click="openRow(item)"
          >
            {{ t("gpsHistory.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <p class="gw-footnote">{{ t("gpsHistory.footnote") }}</p>

    <GpsDataHistoryDrawer v-model="drawer" :row="selected" />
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
/* The "to" field has a hint under it, so the dates row lines up at the top */
.search__row--dates {
  align-items: flex-start;
}
.search__row--dates :deep(.gw-date-range__field) {
  flex: 1 1 190px;
  max-width: 280px;
}
/* Same offset as a FormField label (13px line + 6px gap), so the button lines up with the fields */
.search__submit {
  padding-top: calc(var(--gw-font-size-xs) * var(--gw-line-height) + 6px);
}
.search__device {
  flex: 2 1 260px;
}
.search__equip {
  flex: 1 1 180px;
}
.seg-field {
  flex: none;
}
.mono-input :deep(input) {
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-sm);
}
.readonly-field :deep(.v-field) {
  background: var(--gw-surface-muted);
}
.range-error {
  font-size: var(--gw-font-size-xs);
}
.api-note {
  font-size: var(--gw-font-size-2xs);
}
.results__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
}
.type-filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.type-filter__select {
  min-width: 200px;
}
.type-filter__select :deep(.v-field) {
  font-size: var(--gw-font-size-xs);
}
.alerts {
  padding: var(--gw-space-3) var(--gw-space-4) 0;
}
.muted {
  color: var(--gw-text-3);
}
.unknown {
  color: var(--gw-disabled);
}
.cell-sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.sub-code {
  margin-top: 2px;
}
.mono-sm,
.text-sm {
  font-size: var(--gw-font-size-xs);
}
.nowrap {
  white-space: nowrap;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
.delay--warning {
  color: var(--gw-badge-warning-fg);
  font-weight: 600;
}
.delay--error {
  color: var(--gw-danger);
  font-weight: 600;
}
</style>
