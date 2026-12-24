<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  type DeviceLastStatus,
  type DeviceLastStatusEnvelope,
  type DeviceLastStatusResponse,
} from "@/api";
import AutoRefreshControl from "@/components/ui/AutoRefreshControl.vue";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import DataTable from "@/components/ui/DataTable.vue";
import FormField from "@/components/ui/FormField.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SearchInput from "@/components/ui/SearchInput.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatCard from "@/components/ui/StatCard.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useAutoRefresh } from "@/composables/useAutoRefresh";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { tr } from "@/i18n";
import { downloadExcel, exportColumns, orDash } from "@/utils/format";
import DeviceLastStatusDrawer from "./DeviceLastStatusDrawer.vue";
import {
  agoText,
  categoryTone,
  dateOnly,
  diffText,
  secondsSince,
  STATUS_TONE,
  SWIPE_IN,
  timeMs,
} from "./lastStatus";

type Row = DeviceLastStatusResponse;
type StatusFilter = "ALL" | DeviceLastStatus | "MISMATCH";

// Rows per page: 50 by default, 10/25/50/100/All to pick (as before the redesign)
const PAGE_SIZES = [10, 25, 50, 100, -1];
const pageSize = ref(50);
const REFRESH_SEC = 60;
// Used until the first response arrives
const DEFAULT_ONLINE_MIN = 5;
const DEFAULT_MISMATCH_SEC = 60;

// Several fields share a cell; `key` is what the column sorts by
const headers = [
  { title: "lastStatus.col.device", key: "serialNo" },
  { title: "lastStatus.col.categoryModel", key: "categoryId" },
  { title: "lastStatus.col.recordTime", key: "recordTime" },
  { title: "col.status", key: "status" },
  { title: "col.engine", key: "engineStatus" },
  { title: "lastStatus.col.swipe", key: "swipeTime" },
  { title: "lastStatus.col.diffMI", key: "diffMISec" },
  { title: "lastStatus.col.diffProvider", key: "diffProviderSec" },
  { title: "col.customer", key: "customerName" },
  { title: "", key: "view", sortable: false, align: "end" as const },
];

// Excel keeps one field per column
const exportHeaders = [
  { title: "col.status", key: "status" },
  { title: "col.serialNo", key: "serialNo" },
  { title: "col.plateNo", key: "plateNo" },
  { title: "col.province", key: "provinceName" },
  { title: "col.customer", key: "customerName" },
  { title: "col.category", key: "categoryId" },
  { title: "col.gpsModel", key: "gpsModelName" },
  { title: "col.recordTime", key: "recordTime" },
  { title: "col.receiveTime", key: "receiveTime" },
  { title: "col.ageSec", key: "ageSec" },
  { title: "col.diffMISec", key: "diffMISec" },
  { title: "col.diffProviderSec", key: "diffProviderSec" },
  { title: "col.engine", key: "engineStatus" },
  { title: "col.latitude", key: "latitude" },
  { title: "col.longitude", key: "longitude" },
];

const { t } = useI18n();
const heading = usePageHeading();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();

const res = ref<DeviceLastStatusEnvelope>();
const loadedAt = ref("");
const loadedMs = ref(Date.now());
const q = ref("");
const category = ref("ALL");
const model = ref<string | null>(null);
const status = ref<StatusFilter>("ALL");
const page = ref(1);

async function load() {
  const r = await run(deviceApi.lastStatus);
  if (!r) return;
  res.value = r;
  loadedMs.value = Date.now();
  loadedAt.value = dayjs(loadedMs.value).format("HH:mm:ss");
}

// Auto refresh every minute by default; paused while a load is running, the browser
// tab is hidden or this page's tab is in the background. `now` ticks every second
// so the "x ago" texts stay fresh between loads (no API call).
const { interval, countdown, now, reset } = useAutoRefresh(load, {
  loading,
  interval: REFRESH_SEC,
});
function refresh() {
  reset();
  load();
}
onMounted(load);

// The API's ageSec is as of the load; add the time since then
const ageNow = (r: Row) =>
  (r.ageSec ?? 0) + Math.max(0, (now.value - loadedMs.value) / 1000);

// Detail drawer, kept by serialNo so it follows the row across reloads
const drawer = ref(false);
const selectedSerial = ref<string>();
const selected = computed(() =>
  rows.value.find((r) => r.serialNo === selectedSerial.value),
);
function openDetail(r: Row) {
  selectedSerial.value = r.serialNo;
  drawer.value = true;
}

function swipeCaption(r: Row) {
  const sec = secondsSince(r.swipeTime, now.value);
  const time = timeMs(r.swipeTime);
  return sec == null ? time : `${time} · ${agoText(sec)}`;
}

const rows = computed(() => res.value?.data ?? []);
const summary = computed(() => res.value?.summary);
const onlineMin = computed(
  () => summary.value?.onlineMinutes ?? DEFAULT_ONLINE_MIN,
);
const mismatchSec = computed(
  () => summary.value?.mismatchSec ?? DEFAULT_MISMATCH_SEC,
);

const off = (v: number | null) => v != null && Math.abs(v) > mismatchSec.value;
const misMI = (r: Row) => off(r.diffMISec);
const misProvider = (r: Row) => off(r.diffProviderSec);
const isMismatch = (r: Row) => misMI(r) || misProvider(r);

const categories = computed(() =>
  [...new Set(rows.value.map((r) => r.categoryId).filter(Boolean))].sort(),
);
const categoryOptions = computed(() => [
  { value: "ALL", label: t("lastStatus.allCategories") },
  ...categories.value.map((c) => ({ value: c, label: c })),
]);
// Models offered for the chosen category only
const models = computed(() =>
  [
    ...new Set(
      rows.value
        .filter(
          (r) => category.value === "ALL" || r.categoryId === category.value,
        )
        .map((r) => r.gpsModelName)
        .filter(Boolean),
    ),
  ].sort(),
);
const modelItems = computed(() => [
  { title: t("lastStatus.allModels"), value: null },
  ...models.value.map((m) => ({ title: m, value: m })),
]);
watch(models, (list) => {
  if (model.value && !list.includes(model.value)) model.value = null;
});

const query = computed(() => (q.value ?? "").trim().toLowerCase());
const filtered = computed(
  () => !!query.value || category.value !== "ALL" || !!model.value,
);
/** Any filter, the status cards included (shows "ล้างตัวกรอง") */
const anyFilter = computed(() => filtered.value || status.value !== "ALL");
function clearFilters() {
  q.value = "";
  category.value = "ALL";
  model.value = null;
  status.value = "ALL";
}

// Rows matching search / category / model; the stat cards count these
const base = computed(() =>
  rows.value.filter(
    (r) =>
      (category.value === "ALL" || r.categoryId === category.value) &&
      (!model.value || r.gpsModelName === model.value) &&
      (!query.value ||
        [r.serialNo, r.plateNo, r.customerName].some((v) =>
          v?.toLowerCase().includes(query.value),
        )),
  ),
);

const shown = computed(() =>
  base.value.filter((r) =>
    status.value === "ALL"
      ? true
      : status.value === "MISMATCH"
        ? isMismatch(r)
        : r.status === status.value,
  ),
);
watch([q, category, model, status], () => (page.value = 1));

// Counts come from the API summary; with filters they are counted here
const counts = computed(() => {
  const s = summary.value;
  const list = base.value;
  const by = (st: DeviceLastStatus) =>
    list.filter((r) => r.status === st).length;
  const useApi = s && !filtered.value;
  return {
    total: useApi ? s.total : list.length,
    online: useApi ? s.online : by("ONLINE"),
    offline: useApi ? s.offline : by("OFFLINE"),
    never: useApi ? s.never : by("NEVER"),
    mismatchMI: useApi ? s.mismatchMI : list.filter(misMI).length,
    mismatchProvider: useApi
      ? s.mismatchProvider
      : list.filter(misProvider).length,
    // The summary has no union of the two, so it is always counted here
    mismatch: list.filter(isMismatch).length,
  };
});

type StatTone = "default" | "success" | "warning" | "danger";
const stats = computed(() => {
  const c = counts.value;
  const min = onlineMin.value;
  return [
    {
      key: "ALL",
      label: t("lastStatus.stat.total"),
      value: c.total,
      sub: t(
        filtered.value
          ? "lastStatus.stat.totalSubFiltered"
          : "lastStatus.stat.totalSub",
      ),
    },
    {
      key: "ONLINE",
      label: t("lastStatus.stat.online"),
      value: c.online,
      sub: t("lastStatus.stat.onlineSub", { min }),
      tone: "success",
    },
    {
      key: "OFFLINE",
      label: t("lastStatus.stat.offline"),
      value: c.offline,
      sub: t("lastStatus.stat.offlineSub", { min }),
      tone: "danger",
    },
    {
      key: "NEVER",
      label: t("lastStatus.stat.never"),
      value: c.never,
      sub: t("lastStatus.stat.neverSub"),
    },
    {
      key: "MISMATCH",
      label: t("lastStatus.stat.mismatch"),
      value: c.mismatch,
      sub: t("lastStatus.stat.mismatchSub", {
        mi: c.mismatchMI,
        provider: c.mismatchProvider,
        sec: mismatchSec.value,
      }),
      tone: c.mismatch ? "warning" : undefined,
    },
  ] as {
    key: StatusFilter;
    label: string;
    value: number;
    sub: string;
    tone?: StatTone;
  }[];
});

const refInfo = computed(() => {
  const r = res.value?.ref;
  if (!r?.at) return "";
  const at = dayjs(r.at);
  return t("lastStatus.infoRef", {
    at: at.isValid() ? at.format("HH:mm:ss") : r.at,
    ttl: r.ttlSec,
  });
});

const sourceErrors = computed(() => res.value?.errors ?? []);

// + = gateway behind (danger), - = other system older (warning)
const diffTone = (v: number) => (v > 0 ? "danger" : "warning");
const diffClass = (v: number | null) =>
  v == null ? "diff--none" : v === 0 ? "diff--ok" : undefined;

const tableHeaders = computed(() =>
  headers.map((h) => ({ ...h, title: tr(h.title) })),
);

const exporting = ref(false);

async function exportExcel() {
  const stamp = dayjs().format("YYYYMMDD-HHmmss");
  exporting.value = true;
  try {
    // Every field the API sends: the known columns first, then the rest by key
    const items = shown.value.map((r) => ({
      ...r,
      status: t(`lastStatus.status.${r.status}`),
    })) as unknown as Record<string, unknown>[];
    await downloadExcel(
      `${menuItem.value?.name ?? "device-last-status"}-${stamp}.xlsx`,
      exportColumns(
        exportHeaders.map((h) => ({ ...h, title: tr(h.title) })),
        items,
      ),
      items,
    );
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("lastStatus.subtitle", { min: onlineMin }) }}</template>
    <template #actions>
      <AutoRefreshControl
        v-model="interval"
        :updated-at="loadedAt"
        :countdown="countdown"
        :loading="loading"
        @refresh="refresh"
      />
    </template>
  </PageHeader>

  <div class="page-stack">
    <NoticeBox v-if="error" tone="danger">{{ error }}</NoticeBox>
    <NoticeBox v-if="sourceErrors.length" tone="warning" :title="t('lastStatus.partialTitle')">
      <span v-for="(e, i) in sourceErrors" :key="i">
        <span class="font-mono source">{{ e.source }}</span>
        <template v-if="e.message"> · {{ e.message }}</template>
      </span>
    </NoticeBox>

    <div class="stats" role="group" :aria-label="t('lastStatus.summary')">
      <StatCard
        v-for="s in stats"
        :key="s.key"
        :label="s.label"
        :value="s.value"
        :sub="s.sub"
        :tone="s.tone"
        :pressed="status === s.key"
        large
        @click="status = s.key"
      />
    </div>

    <BaseCard :label="t('common.filters')">
      <div class="filters">
        <FormField :label="t('lastStatus.search')" class="filters__search">
          <SearchInput
            v-model="q"
            :label="t('lastStatus.search')"
            :placeholder="t('lastStatus.searchPlaceholder')"
          />
        </FormField>
        <div class="seg-field">
          <span class="seg-field__label" aria-hidden="true">{{ t("lastStatus.category") }}</span>
          <SegmentedFilter v-model="category" :options="categoryOptions" :label="t('lastStatus.category')" />
        </div>
        <FormField :label="t('lastStatus.gpsModel')" class="filters__model">
          <v-select
            v-model="model"
            :items="modelItems"
            class="gw-field"
            density="compact"
            variant="outlined"
            hide-details
          />
        </FormField>
      </div>
    </BaseCard>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <span>
          <i18n-t keypath="lastStatus.info" scope="global">
            <template #shown><strong>{{ shown.length.toLocaleString() }}</strong></template>
            <template #total>{{ counts.total.toLocaleString() }}</template>
          </i18n-t>
          <span class="muted">
            · {{ t("lastStatus.loadedAt", { at: loadedAt || "-" }) }}
            <template v-if="refInfo"> · {{ refInfo }}</template>
          </span>
        </span>
        <span class="header-actions">
          <button v-if="anyFilter" type="button" class="link-btn" @click="clearFilters">
            {{ t("lastStatus.clearFilters") }}
          </button>
          <BaseButton
            v-if="can('export')"
            data-tour="export"
            size="xs"
            icon="mdi-microsoft-excel"
            :disabled="!shown.length"
            :loading="exporting"
            @click="exportExcel"
          >
            {{ t("common.exportExcel") }}
          </BaseButton>
        </span>
      </template>

      <DataTable
        v-model:page="page"
        :headers="tableHeaders"
        :items="shown"
        item-value="serialNo"
        v-model:items-per-page="pageSize"
        :page-sizes="PAGE_SIZES"
        :selected="drawer ? selectedSerial : undefined"
        :loading="loading"
        :no-data-text="t('lastStatus.noData')"
        :min-width="1100"
        small-headers
        clickable
        @click:row="openDetail"
      >
        <template #footer-info>
          {{
            pageSize < 0
              ? t("common.showingRows", { n: shown.length.toLocaleString() })
              : t("lastStatus.page", { page, size: pageSize })
          }}
        </template>
        <template #item.serialNo="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.serialNo }}</span>
          <span class="cell-sub nowrap">{{ orDash(item.plateNo) }} {{ item.provinceName ?? "" }}</span>
        </template>
        <template #item.categoryId="{ item }">
          <StatusBadge v-if="item.categoryId" :tone="categoryTone(item.categoryId)" class="font-mono">
            {{ item.categoryId }}
          </StatusBadge>
          <span class="cell-sub cell-sub--gap nowrap">{{ orDash(item.gpsModelName) }}</span>
        </template>
        <template #item.recordTime="{ value }">
          <template v-if="value">
            <span class="nowrap tabular">{{ dateOnly(value) }}</span>
            <span class="cell-sub nowrap tabular">{{ timeMs(value) }}</span>
          </template>
          <span v-else class="none">—</span>
        </template>
        <template #item.status="{ item }">
          <StatusBadge :tone="STATUS_TONE[item.status as DeviceLastStatus]">
            {{ t(`lastStatus.status.${item.status}`) }}
          </StatusBadge>
          <span v-if="item.status !== 'NEVER'" class="cell-sub cell-sub--gap nowrap">
            {{ agoText(ageNow(item)) }}
          </span>
        </template>
        <template #item.engineStatus="{ item }">
          <StatusBadge v-if="item.status !== 'NEVER'" :tone="item.engineStatus ? 'success' : 'neutral'">
            {{ t(item.engineStatus ? "lastStatus.engine.on" : "lastStatus.engine.off") }}
          </StatusBadge>
          <span v-else class="none">—</span>
        </template>
        <template #item.swipeTime="{ item }">
          <template v-if="item.swipeTime">
            <StatusBadge :tone="item.swipeType === SWIPE_IN ? 'success' : 'warning'">
              {{ t(item.swipeType === SWIPE_IN ? "lastStatus.swipe.in" : "lastStatus.swipe.out") }}
            </StatusBadge>
            <span class="cell-sub cell-sub--gap nowrap tabular">{{ swipeCaption(item as Row) }}</span>
          </template>
          <span v-else class="swipe-none nowrap">{{ t("lastStatus.swipe.none") }}</span>
        </template>
        <template v-for="k in ['diffMISec', 'diffProviderSec'] as const" :key="k" #[`item.${k}`]="{ value }">
          <StatusBadge v-if="off(value)" :tone="diffTone(value)" class="font-mono">
            {{ diffText(value) }}
          </StatusBadge>
          <span v-else class="font-mono mono-sm nowrap" :class="diffClass(value)">
            {{ diffText(value) }}
          </span>
        </template>
        <template #item.customerName="{ value }">
          <span class="customer">{{ orDash(value) }}</span>
        </template>
        <template #item.view="{ item }">
          <BaseButton size="xs" :aria-label="`${t('lastStatus.view')} ${item.serialNo}`" @click.stop="openDetail(item as Row)">
            {{ t("lastStatus.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <p class="gw-footnote">
      <i18n-t keypath="lastStatus.footnote" scope="global">
        <template #sec>{{ mismatchSec }}</template>
        <template #summary><span class="font-mono">summary</span></template>
        <template #ref><span class="font-mono">ref</span></template>
      </i18n-t>
    </p>

    <DeviceLastStatusDrawer
      v-model="drawer"
      :device="selected"
      :stale-sec="mismatchSec"
      :now="now"
      :loaded-at="loadedAt"
    />
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.source {
  font-weight: 600;
}
.stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: var(--gw-space-3);
}
/* StatCard has no danger tone: the Offline number is red */
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-3);
  align-items: flex-end;
}
.filters__search {
  flex: 2 1 260px;
}
.filters__model {
  flex: 1 1 200px;
}
.seg-field {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 6px;
}
.seg-field__label {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.header-actions {
  display: flex;
  align-items: center;
  gap: var(--gw-space-2);
}
.link-btn {
  min-height: var(--gw-control-height-sm);
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: var(--gw-primary);
  font: inherit;
  font-size: var(--gw-font-size-xs);
  cursor: pointer;
}
.link-btn:hover {
  color: var(--gw-primary-hover);
}
.link-btn:focus-visible {
  outline: 2px solid var(--gw-primary);
  outline-offset: 2px;
  border-radius: var(--gw-radius-control);
}
.muted {
  color: var(--gw-text-3);
}
.cell-sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.cell-sub--gap {
  margin-top: 2px;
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
.none,
.diff--none {
  color: var(--gw-disabled);
}
.diff--ok {
  color: var(--gw-badge-success-fg);
}
.swipe-none {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-disabled);
}
.customer {
  display: block;
  min-width: 120px;
  max-width: 200px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
</style>
