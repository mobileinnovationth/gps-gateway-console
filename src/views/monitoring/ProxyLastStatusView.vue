<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  destinationApi,
  deviceApi,
  type DestinationSelect,
  type ProxyLastState,
  type ProxyLastStatus,
  type ProxyLastStatusSummary,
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
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useAutoRefresh } from "@/composables/useAutoRefresh";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { tr } from "@/i18n";
import { downloadExcel, exportColumns, orDash } from "@/utils/format";
import { agoText, durationText, proxyLineState, secondsSince } from "./lastStatus";
import ProxyLastStatusDrawer from "./ProxyLastStatusDrawer.vue";

type StatFilter = "ALL" | ProxyLastState;
type Row = ProxyLastStatus & {
  state: ProxyLastState;
  lag: number | null;
  isEvent: boolean;
};

const PAGE_SIZE = 50;
/** Used until the API sends summary.lagMinutes */
const DEFAULT_LAG_MIN = 10;

const STATES: ProxyLastState[] = ["SENT", "PENDING", "LAG", "FAILED", "NEVER"];
const STATE_TONE: Record<ProxyLastState, BadgeTone> = {
  SENT: "success",
  PENDING: "warning",
  LAG: "danger",
  FAILED: "danger",
  NEVER: "neutral",
};
/** Number color of each summary card; "danger" is styled here (StatCard has no red tone) */
const STAT_TONE: Record<StatFilter, "default" | "success" | "warning" | "danger"> = {
  ALL: "default",
  SENT: "success",
  PENDING: "warning",
  LAG: "danger",
  FAILED: "danger",
  NEVER: "default",
};

const headers = [
  { title: "proxyLastStatus.col.device", key: "serialNo" },
  { title: "proxyLastStatus.col.line", key: "proxyCode" },
  { title: "proxyLastStatus.col.recordTime", key: "recordTime" },
  { title: "proxyLastStatus.col.sentTime", key: "sentTime" },
  { title: "proxyLastStatus.col.lag", key: "lag" },
  { title: "col.status", key: "state" },
  { title: "proxyLastStatus.col.reply", key: "sentMsgReply" },
  { title: "", key: "view", sortable: false, align: "end" as const },
];

const exportHeaders = [
  { title: "col.serialNo", key: "serialNo" },
  { title: "col.plateNo", key: "plateNo" },
  { title: "col.gpsModel", key: "gpsModelName" },
  { title: "col.proxyCode", key: "proxyCode" },
  { title: "col.tmId", key: "tmId" },
  { title: "col.type", key: "typeLocation" },
  { title: "col.recordTime", key: "recordTime" },
  { title: "col.sentTime", key: "sentTime" },
  { title: "proxyLastStatus.col.lag", key: "lag" },
  { title: "col.status", key: "state" },
  { title: "col.sentStatus", key: "sentStatus" },
  { title: "col.reply", key: "sentMsgReply" },
  { title: "col.mId", key: "mId" },
  { title: "col.tlId", key: "tlId" },
];

const { t } = useI18n();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

const destinations = ref<DestinationSelect[]>([]);
const destination = ref<DestinationSelect>();
const raw = ref<ProxyLastStatus[]>([]);
const summary = ref<ProxyLastStatusSummary>();
const loadedAt = ref("");
const q = ref("");
const category = ref("ALL");
const model = ref<string | null>(null);
const stat = ref<StatFilter>("ALL");
const page = ref(1);

const timeMs = (v: string | null | undefined) => {
  const d = dayjs(v);
  return v && d.isValid() ? d.format("HH:mm:ss.SSS") : "-";
};
const dateOnly = (v: string | null | undefined) => {
  const d = dayjs(v);
  return v && d.isValid() ? d.format("YYYY-MM-DD") : "-";
};

/** tmType of the line (from the row, else the selected destination), plus typeLocation when it differs */
const lineTypes = (r: { tmType?: string; typeLocation?: string }) =>
  [...new Set([r.tmType || destination.value?.tmType, r.typeLocation].filter(Boolean))].join(" · ");

// Grouped by proxyCode, then line (the API does not sort)
const destinationItems = computed(() =>
  [...destinations.value]
    .sort((a, b) => a.proxyCode.localeCompare(b.proxyCode) || a.tmId - b.tmId)
    .map((d) => {
      const args = { code: d.proxyCode, type: d.tmType, tmId: d.tmId, at: timeMs(d.lastsentAt) };
      return {
        value: d,
        title: d.lastsentAt
          ? t("proxyLastStatus.destinationOption", args)
          : t("proxyLastStatus.destinationOptionNever", args),
      };
    }),
);

async function load() {
  reset();
  if (!destination.value) return;
  const { proxyCode, tmId } = destination.value;
  const res = await run(() => deviceApi.proxyLastStatus({ proxycode: proxyCode, tmId }));
  if (!res) return;
  raw.value = res.data ?? [];
  summary.value = res.summary;
  loadedAt.value = dayjs().format("HH:mm:ss");
}

function onDestination() {
  raw.value = [];
  summary.value = undefined;
  load();
}

onMounted(async () => {
  destinations.value = (await run(destinationApi.list)) ?? [];
});

// Auto refresh (every minute by default), only once a destination is chosen.
// Paused while loading or when the page / tab is hidden; `now` keeps the "x ago" texts fresh.
const { interval, countdown, now, reset } = useAutoRefresh(load, {
  loading,
  enabled: () => !!destination.value,
});

const lagMin = computed(() => summary.value?.lagMinutes ?? DEFAULT_LAG_MIN);

// status / lagSec come from the API; worked out here when it doesn't send them
const rows = computed<Row[]>(() => raw.value.map((r) => ({ ...r, ...proxyLineState(r, lagMin.value) })));

// Detail drawer. Kept by key so an auto refresh updates the open row.
const drawer = ref(false);
const selectedKey = ref("");
const rowKey = (r: ProxyLastStatus) => `${r.serialNo}|${r.tmId}`;
const selected = computed(() => rows.value.find((r) => rowKey(r) === selectedKey.value));
function openRow(r: Row) {
  selectedKey.value = rowKey(r);
  drawer.value = true;
}

const categories = computed(() => [...new Set(rows.value.map((r) => r.categoryId).filter(Boolean))].sort());
const categoryOptions = computed(() => [
  { value: "ALL", label: t("proxyLastStatus.allCategories") },
  ...categories.value.map((c) => ({ value: c, label: c })),
]);
// Models offered for the chosen category only
const models = computed(() =>
  [
    ...new Set(
      rows.value
        .filter((r) => category.value === "ALL" || r.categoryId === category.value)
        .map((r) => r.gpsModelName)
        .filter(Boolean),
    ),
  ].sort(),
);
const modelItems = computed(() => [
  { title: t("proxyLastStatus.allModels"), value: null },
  ...models.value.map((m) => ({ title: m, value: m })),
]);
watch(models, (list) => {
  if (model.value && !list.includes(model.value)) model.value = null;
});

const query = computed(() => (q.value ?? "").trim().toLowerCase());
const filtered = computed(() => !!query.value || category.value !== "ALL" || !!model.value);
// Rows matching search / category / model; the stat cards count these
const base = computed(() =>
  rows.value.filter(
    (r) =>
      (category.value === "ALL" || r.categoryId === category.value) &&
      (!model.value || r.gpsModelName === model.value) &&
      (!query.value || [r.serialNo, r.plateNo, r.customerName].some((v) => v?.toLowerCase().includes(query.value))),
  ),
);
const shown = computed(() => (stat.value === "ALL" ? base.value : base.value.filter((r) => r.state === stat.value)));
watch([q, category, model, stat], () => (page.value = 1));

// Counts come from the API summary; with filters they are counted here
const counts = computed(() => {
  // Any field the API leaves out is counted here instead
  const s = filtered.value ? undefined : summary.value;
  const by = (st: ProxyLastState) => base.value.filter((r) => r.state === st).length;
  return {
    ALL: s?.total ?? base.value.length,
    SENT: s?.sent ?? by("SENT"),
    PENDING: s?.pending ?? by("PENDING"),
    LAG: s?.lag ?? by("LAG"),
    FAILED: s?.failed ?? by("FAILED"),
    NEVER: s?.never ?? by("NEVER"),
  };
});

const stats = computed(() =>
  (["ALL", ...STATES] as StatFilter[]).map((key) => ({
    key,
    label: t(`proxyLastStatus.stat.${key}`),
    sub: t(`proxyLastStatus.stat.${key}Sub`, { min: lagMin.value }),
    value: counts.value[key],
    tone: STAT_TONE[key],
  })),
);
/** Clicking the pressed card again shows all */
function pickStat(key: StatFilter) {
  stat.value = stat.value === key ? "ALL" : key;
}

/** Destination lines that are not "location" only send on events */
const eventLineType = computed(() => {
  const type = destination.value?.tmType;
  return type && type.toLowerCase() !== "location" ? type : "";
});

const noDataText = computed(() =>
  !destination.value
    ? t("proxyLastStatus.pickDestination")
    : rows.value.length
      ? t("proxyLastStatus.noMatch")
      : t("proxyLastStatus.noDevices"),
);

const tableHeaders = computed(() => headers.map((h) => ({ ...h, title: tr(h.title) })));

function sentCaption(r: Row) {
  const sec = secondsSince(r.sentTime, now.value);
  const time = timeMs(r.sentTime);
  return sec == null ? time : `${time} · ${agoText(sec)}`;
}

const exporting = ref(false);
async function exportExcel() {
  const stamp = dayjs().format("YYYYMMDD-HHmmss");
  exporting.value = true;
  try {
    // Every field the API sends: the known columns first, then the rest by key
    // (isEvent is a page-only flag, not API data)
    const items = shown.value.map(({ isEvent: _, ...r }) => ({
      ...r,
      state: t(`proxyLastStatus.status.${r.state}`),
    })) as unknown as Record<string, unknown>[];
    await downloadExcel(
      `${menuItem.value?.name ?? "proxy-last-status"}-${stamp}.xlsx`,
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
    <template #description>{{ t("proxyLastStatus.subtitle") }}</template>
    <template #actions>
      <AutoRefreshControl
        v-model="interval"
        :updated-at="loadedAt"
        :countdown="countdown"
        :loading="loading"
        :disabled="!destination"
        @refresh="load"
      />
    </template>
  </PageHeader>

  <div class="page-stack">
    <BaseCard :label="t('proxyLastStatus.destinationSection')">
      <div class="dest-card">
        <div class="dest-row">
          <FormField :label="t('proxyLastStatus.destination')" required class="dest-field">
            <v-select
              v-model="destination"
              :items="destinationItems"
              :placeholder="t('proxyLastStatus.pickDestination')"
              class="gw-field"
              density="compact"
              variant="outlined"
              hide-details
              @update:model-value="onDestination"
            />
          </FormField>
          <BaseButton variant="primary" :loading="loading" :disabled="!destination" @click="load">
            {{ t("common.search") }}
          </BaseButton>
        </div>
        <p class="gw-footnote">{{ t("proxyLastStatus.hint") }}</p>
      </div>
    </BaseCard>

    <div role="group" :aria-label="t('proxyLastStatus.summary')" class="stats">
      <StatCard
        v-for="s in stats"
        :key="s.key"
        :label="s.label"
        :value="s.value"
        :sub="s.sub"
        :tone="s.tone"
        :pressed="stat === s.key"
        large
        @click="pickStat(s.key)"
      />
    </div>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <div class="toolbar">
          <span>
            <i18n-t keypath="proxyLastStatus.info" scope="global">
              <template #shown>
                <strong>{{ shown.length.toLocaleString() }}</strong>
              </template>
              <template #total>{{ counts.ALL.toLocaleString() }}</template>
            </i18n-t>
          </span>
          <SearchInput
            v-model="q"
            :label="t('proxyLastStatus.searchLabel')"
            :placeholder="t('proxyLastStatus.searchPlaceholder')"
            class="gw-field--sm toolbar__search"
          />
          <SegmentedFilter
            v-if="categories.length"
            v-model="category"
            :options="categoryOptions"
            :label="t('proxyLastStatus.category')"
          />
          <v-select
            v-model="model"
            :items="modelItems"
            :aria-label="t('proxyLastStatus.gpsModel')"
            class="gw-field gw-field--sm toolbar__model"
            density="compact"
            variant="outlined"
            hide-details
          />
        </div>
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
      </template>

      <NoticeBox v-if="eventLineType" tone="info" class="strip">
        {{ t("proxyLastStatus.eventLine", { types: eventLineType }) }}
      </NoticeBox>
      <NoticeBox v-if="error" tone="danger" class="strip">{{ error }}</NoticeBox>

      <DataTable
        v-model:page="page"
        :headers="tableHeaders"
        :items="shown"
        :item-value="rowKey"
        :items-per-page="PAGE_SIZE"
        :selected="drawer ? selectedKey : undefined"
        :loading="loading"
        :no-data-text="noDataText"
        :min-width="1040"
        small-headers
      >
        <template #footer-info>{{ t("proxyLastStatus.page", { page, size: PAGE_SIZE }) }}</template>
        <template #item.serialNo="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.serialNo }}</span>
          <span class="cell-sub nowrap">{{ orDash(item.plateNo) }} · {{ orDash(item.gpsModelName) }}</span>
        </template>
        <template #item.proxyCode="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.proxyCode }} #{{ item.tmId }}</span>
          <span v-if="lineTypes(item)" class="cell-sub nowrap">{{ lineTypes(item) }}</span>
        </template>
        <template #item.recordTime="{ value }">
          <template v-if="value">
            <span class="nowrap tabular">{{ dateOnly(value) }}</span>
            <span class="cell-sub nowrap tabular">{{ timeMs(value) }}</span>
          </template>
          <span v-else class="faint">—</span>
        </template>
        <template #item.sentTime="{ item }">
          <template v-if="item.sentTime">
            <span class="nowrap tabular">{{ dateOnly(item.sentTime) }}</span>
            <span class="cell-sub nowrap tabular">{{ sentCaption(item as Row) }}</span>
          </template>
          <span v-else class="faint">—</span>
        </template>
        <template #item.lag="{ item }">
          <span v-if="item.isEvent" class="lag-note nowrap">{{ t("proxyLastStatus.byEvent") }}</span>
          <StatusBadge v-else-if="item.lag" :tone="item.state === 'LAG' ? 'danger' : 'warning'">
            {{ durationText(item.lag) }}
          </StatusBadge>
          <span v-else-if="item.lag === 0" class="lag-note lag-note--ok nowrap">
            {{ t("proxyLastStatus.noLag") }}
          </span>
          <span v-else class="faint">—</span>
        </template>
        <template #item.state="{ item }">
          <StatusBadge :tone="STATE_TONE[(item as Row).state]">
            {{ t(`proxyLastStatus.status.${item.state}`) }}
          </StatusBadge>
        </template>
        <template #item.sentMsgReply="{ value }">
          <span class="font-mono reply" :title="value || undefined">{{ orDash(value) }}</span>
        </template>
        <template #item.view="{ item }">
          <BaseButton
            size="xs"
            :aria-label="`${t('proxyLastStatus.viewTitle')} ${item.serialNo} #${item.tmId}`"
            @click="openRow(item as Row)"
          >
            {{ t("proxyLastStatus.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <p class="gw-footnote">{{ t("proxyLastStatus.footnote", { min: lagMin }) }}</p>

    <ProxyLastStatusDrawer v-model="drawer" :row="selected" :lag-min="lagMin" :now="now" :loaded-at="loadedAt" />
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.dest-card {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-3);
}
.dest-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--gw-space-3);
}
.dest-field {
  flex: 0 1 460px;
  min-width: 260px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: var(--gw-space-3);
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-3);
}
.toolbar__search {
  flex: 0 1 240px;
  min-width: 180px;
}
.toolbar__model {
  flex: 0 1 180px;
  min-width: 150px;
}
/* Full-width strip between the toolbar and the table */
.page-stack .strip {
  padding: var(--gw-space-2) var(--gw-space-4);
  border-radius: 0;
  font-size: var(--gw-font-size-xs);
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
.faint {
  color: var(--gw-disabled);
}
.lag-note {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.lag-note--ok {
  color: var(--gw-badge-success-fg);
}
.reply {
  display: block;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}
</style>
