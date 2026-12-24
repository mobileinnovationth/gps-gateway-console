<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import {
  deviceApi,
  type RegisterAction,
  type RegistrationLogInfo,
  type RegistrationLogPage,
  type RegistrationLogQuery,
  type RegistrationLogRow,
  type RegistrationResult,
} from "@/api";
import DateRangeFields from "@/components/DateRangeFields.vue";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import DataTable from "@/components/ui/DataTable.vue";
import FormField from "@/components/ui/FormField.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { tr } from "@/i18n";
import {
  downloadExcel,
  orDash,
  rangeHours,
  toApiDate,
  toInputDate,
} from "@/utils/format";
import RegistrationLogDrawer from "./RegistrationLogDrawer.vue";
import {
  ACTION_TONE,
  datePart,
  fetchAll,
  PAGE_SIZE,
  PAGE_SIZES,
  RESULT_TONE,
  shortMessage,
  stamp,
  timePart,
} from "./registration";

type Row = RegistrationLogRow;
type Quick = "today" | "7d" | "31d" | "custom";

const MAX_DAYS = 31;
const MAX_HOURS = MAX_DAYS * 24;
/** Days back (besides today) for each quick range */
const QUICK_DAYS: Record<Exclude<Quick, "custom">, number> = {
  today: 0,
  "7d": 6,
  "31d": MAX_DAYS - 1,
};

const headers = [
  { title: "common.time", key: "createdAt", sortable: false },
  { title: "devReg.col.device", key: "serialNo", sortable: false },
  { title: "col.proxy", key: "proxyCode", sortable: false },
  { title: "Action", key: "action", sortable: false },
  { title: "devRegLog.col.result", key: "result", sortable: false },
  { title: "HTTP", key: "httpStatus", sortable: false },
  { title: "devRegLog.col.message", key: "errorMessage", sortable: false },
  { title: "devRegLog.col.by", key: "createdBy", sortable: false },
  { title: "", key: "view", sortable: false, align: "end" as const },
];

const exportHeaders = [
  { title: "logId", key: "logId" },
  { title: "common.time", key: "createdAt" },
  { title: "col.serialNo", key: "serialNo" },
  { title: "col.plateNo", key: "plateNo" },
  { title: "col.mId", key: "mId" },
  { title: "col.deviceId", key: "deviceId" },
  { title: "col.imei", key: "imeiNo" },
  { title: "col.proxy", key: "proxyCode" },
  { title: "Action", key: "action" },
  { title: "devRegLog.col.result", key: "result" },
  { title: "HTTP", key: "httpStatus" },
  { title: "devRegLog.col.message", key: "errorMessage" },
  { title: "devRegLog.col.by", key: "createdBy" },
  { title: "devReg.payload", key: "payload" },
  { title: "devRegLog.response", key: "response" },
];

const { t } = useI18n();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();
const route = useRoute();
const heading = usePageHeading();

const info = ref<RegistrationLogInfo>();
const res = ref<RegistrationLogPage>();

// Filters
const quick = ref<Quick>("7d");
const from = ref("");
const to = ref("");
const mId = ref<number | null>(null);
const proxyCode = ref<string | null>(null);
const action = ref<RegisterAction | "ALL">("ALL");
const result = ref<RegistrationResult | "ALL">("ALL");
const q = ref("");
const page = ref(1);
const pageSize = ref(PAGE_SIZE);
/** Filters of the last search; paging and Export reuse them */
const applied = ref<Omit<RegistrationLogQuery, "page" | "pageSize">>();

// A quick range sets the dates; editing a date by hand switches to "custom"
let quickRange = ["", ""];
function setQuick(v: Quick) {
  quick.value = v;
  if (v === "custom") return;
  quickRange = [
    toInputDate(dayjs().startOf("day").subtract(QUICK_DAYS[v], "day")),
    toInputDate(dayjs()),
  ];
  [from.value, to.value] = quickRange;
}
setQuick("7d");
watch([from, to], ([f, e]) => {
  if (f !== quickRange[0] || e !== quickRange[1]) quick.value = "custom";
});

const devices = computed(() => info.value?.devices ?? []);
const device = computed(() => devices.value.find((d) => d.mId === mId.value));
// With a device chosen, only the proxies it has a log at
const proxies = computed(
  () => device.value?.proxyCodes ?? info.value?.proxies ?? [],
);
watch(proxies, (list) => {
  if (proxyCode.value && list.length && !list.includes(proxyCode.value))
    proxyCode.value = null;
});

const proxyItems = computed(() => [
  { title: t("devReg.allProxies"), value: null },
  ...proxies.value.map((p) => ({ title: p, value: p })),
]);
const deviceItems = computed(() => [
  { title: t("devRegLog.allDevices"), value: null },
  ...devices.value.map((d) => ({
    title: d.plateNo ? `${d.serialNo} · ${d.plateNo}` : d.serialNo,
    value: d.mId,
  })),
]);
const actions = computed<RegisterAction[]>(
  () => info.value?.actions ?? ["ADD", "UPDATE", "REMOVE"],
);
const results = computed<RegistrationResult[]>(
  () => info.value?.results ?? ["SUCCESS", "FAILED"],
);

const tooLong = computed(
  () =>
    !!from.value && !!to.value && rangeHours(from.value, to.value) > MAX_HOURS,
);
const valid = computed(() => !!from.value && !!to.value && !tooLong.value);

async function load() {
  if (!applied.value) return;
  const r = await run(() =>
    deviceApi.registrationLog({
      ...applied.value!,
      page: page.value,
      pageSize: pageSize.value,
    }),
  );
  if (r) res.value = r;
}

/** Search with the current filters from page 1 (unset filters are left out of the body) */
function search() {
  if (!valid.value) {
    error.value = t("devRegLog.rangeTooLong", { days: MAX_DAYS });
    return;
  }
  applied.value = {
    from: toApiDate(from.value),
    // The picker has minutes only; include the whole last minute (… 23:59:59)
    to: dayjs(to.value).endOf("minute").format("YYYY-MM-DD HH:mm:ss"),
    mId: mId.value ?? undefined,
    proxyCode: proxyCode.value ?? undefined,
    action: action.value === "ALL" ? undefined : action.value,
    result: result.value === "ALL" ? undefined : result.value,
    search: (q.value ?? "").trim() || undefined,
  };
  // Changing the page loads through the watch below
  if (page.value === 1) load();
  else page.value = 1;
}

// Paging by the user (a new page size comes with page 1); nothing loads before the first search
watch([page, pageSize], load);

// Filter options have their own loader so they don't clear a search's error / spinner
const infoLoader = useLoader();
onMounted(async () => {
  info.value = await infoLoader.run(deviceApi.registrationLogInfo);
});

// ?mId=&proxyCode= (from DeviceRegistration) selects them and searches the default range.
// Watched, not read once, because the page is kept alive between visits.
watch(
  () => [route.query.mId, route.query.proxyCode],
  ([m, p]) => {
    const id = Number(m);
    if (typeof m !== "string" || !m || !Number.isFinite(id)) return;
    mId.value = id;
    proxyCode.value = typeof p === "string" && p ? p : null;
    action.value = "ALL";
    result.value = "ALL";
    q.value = "";
    setQuick("31d");
    search();
  },
  { immediate: true },
);

const rows = computed(() => res.value?.items ?? []);
const total = computed(() => res.value?.total ?? 0);
// The API has no totals per result, so they are counted on the page shown
const pageCounts = computed(() => {
  if (!rows.value.length) return undefined;
  const failed = rows.value.filter((r) => r.result === "FAILED").length;
  return { success: rows.value.length - failed, failed };
});

// Detail drawer
const drawer = ref(false);
const selected = ref<Row>();
function openDetail(r: Row) {
  selected.value = r;
  drawer.value = true;
}
const selectedId = computed(() => (drawer.value ? selected.value?.logId : undefined));
const tableHeaders = computed(() => headers.map((h) => ({ ...h, title: tr(h.title) })));

// Segmented filters
const quickOptions = computed(() => [
  { value: "today" as Quick, label: t("devRegLog.today") },
  { value: "7d" as Quick, label: t("devRegLog.days", { n: 7 }) },
  { value: "31d" as Quick, label: t("devRegLog.days", { n: MAX_DAYS }) },
  { value: "custom" as Quick, label: t("devRegLog.custom") },
]);
const quickModel = computed({ get: () => quick.value, set: setQuick });
const actionOptions = computed(() => [
  { value: "ALL" as const, label: t("master.filter.all") },
  ...actions.value.map((a) => ({ value: a, label: a })),
]);
const resultOptions = computed(() => [
  { value: "ALL" as const, label: t("master.filter.all") },
  ...results.value.map((r) => ({ value: r, label: r })),
]);

const exporting = ref(false);

async function exportExcel() {
  const f = applied.value;
  if (!f) return;
  exporting.value = true;
  try {
    const all = await run(() =>
      fetchAll((p, size) =>
        deviceApi.registrationLog({ ...f, page: p, pageSize: size }),
      ),
    );
    if (!all) return;
    await downloadExcel(
      `${menuItem.value?.name ?? "device-registration-log"}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
      exportHeaders.map((h) => ({ ...h, title: tr(h.title) })),
      all.map((r) => ({ ...r, createdAt: stamp(r.createdAt) })),
    );
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("devRegLog.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <BaseCard :label="t('common.filters')">
      <div class="filter-card">
        <div class="dates">
          <DateRangeFields v-model:from="from" v-model:to="to" :max-hours="MAX_HOURS" stacked />
          <FormField :label="t('devRegLog.quick')" class="seg-field" group>
            <SegmentedFilter v-model="quickModel" :options="quickOptions" :label="t('devRegLog.quick')" />
          </FormField>
        </div>

        <div class="filters">
          <FormField :label="t('devReg.col.device')" class="filters__device">
            <v-autocomplete v-model="mId" :items="deviceItems" class="gw-field" density="compact" hide-details />
          </FormField>
          <FormField :label="t('col.proxy')" class="filters__proxy">
            <v-select v-model="proxyCode" :items="proxyItems" class="gw-field" density="compact" hide-details />
          </FormField>
          <FormField label="Action" class="seg-field" group>
            <SegmentedFilter v-model="action" :options="actionOptions" label="Action" />
          </FormField>
          <FormField :label="t('devRegLog.col.result')" class="seg-field" group>
            <SegmentedFilter v-model="result" :options="resultOptions" :label="t('devRegLog.col.result')" />
          </FormField>
          <FormField :label="t('common.search')" class="filters__search">
            <v-text-field
              v-model="q"
              type="search"
              :placeholder="t('devRegLog.searchPlaceholder')"
              class="gw-field"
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
        <div v-if="tooLong" class="range-error" role="alert">{{ t("devRegLog.rangeTooLong", { days: MAX_DAYS }) }}</div>

        <p class="footnote">{{ t("devRegLog.footnote", { days: MAX_DAYS }) }}</p>
      </div>
    </BaseCard>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <span v-if="res">
          <strong>{{ total.toLocaleString() }}</strong> {{ t("devRegLog.records") }}
          <span v-if="pageCounts" class="muted">
            · {{ t("devRegLog.pageCounts", { success: pageCounts.success, failed: pageCounts.failed }) }}
          </span>
        </span>
        <span v-else class="muted">{{ t("devRegLog.notSearchedShort") }}</span>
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
      </template>

      <div v-if="error || infoLoader.error.value" class="alerts">
        <v-alert v-if="infoLoader.error.value" type="warning" density="compact">
          {{ t("devRegLog.infoError", { error: infoLoader.error.value }) }}
        </v-alert>
        <v-alert v-if="error" type="error" density="compact">{{ error }}</v-alert>
      </div>

      <DataTable
        v-model:page="page"
        v-model:items-per-page="pageSize"
        :headers="tableHeaders"
        :items="rows"
        :items-length="total"
        item-value="logId"
        :selected="selectedId"
        :loading="loading"
        :page-sizes="PAGE_SIZES"
        :no-data-text="res ? t('devRegLog.noData') : t('devRegLog.notSearched')"
        :min-width="1000"
        small-headers
      >
        <template v-if="!res" #footer-info>{{ t("devRegLog.notSearchedShort") }}</template>
        <template #item.createdAt="{ value }">
          <span class="nowrap tabular">{{ datePart(value) || "-" }}</span>
          <span class="cell-sub nowrap tabular">{{ timePart(value) }}</span>
        </template>
        <template #item.serialNo="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.serialNo }}</span>
          <span class="cell-sub nowrap">{{ orDash(item.plateNo) }}</span>
        </template>
        <template #item.proxyCode="{ value }">
          <span class="font-mono proxy">{{ value }}</span>
        </template>
        <template #item.action="{ item }">
          <StatusBadge :tone="ACTION_TONE[(item as Row).action]">{{ item.action }}</StatusBadge>
        </template>
        <template #item.result="{ item }">
          <StatusBadge :tone="RESULT_TONE[(item as Row).result]">{{ item.result }}</StatusBadge>
        </template>
        <template #item.httpStatus="{ value }">
          <span class="font-mono mono-sm muted-2">{{ value ?? "-" }}</span>
        </template>
        <template #item.errorMessage="{ item }">
          <span :class="['message', { 'message--failed': item.result === 'FAILED' }]">{{ shortMessage(item) }}</span>
        </template>
        <template #item.createdBy="{ value }">
          <span class="nowrap muted-2">{{ orDash(value) }}</span>
        </template>
        <template #item.view="{ item }">
          <BaseButton size="xs" :aria-label="`${t('devReg.view')} logId ${item.logId}`" @click="openDetail(item)">
            {{ t("devReg.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <RegistrationLogDrawer v-model="drawer" :row="selected" />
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
.dates {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--gw-space-3);
}
.dates :deep(.gw-date-range__field) {
  flex: 1 1 220px;
  max-width: 280px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-3);
  align-items: flex-end;
}
.filters__device {
  flex: 1 1 260px;
}
.filters__proxy {
  flex: 0 1 180px;
}
.filters__search {
  flex: 1 1 280px;
}
.seg-field {
  flex: none;
}
.range-error {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-danger);
}
.footnote {
  margin: 0;
  padding-top: var(--gw-space-3);
  border-top: 1px solid var(--gw-border-row);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.alerts {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
  padding: var(--gw-space-3) var(--gw-space-4) 0;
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
.proxy {
  font-weight: 700;
}
.message {
  display: block;
  min-width: 220px;
  max-width: 380px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
  word-break: break-word;
}
.message--failed {
  color: var(--gw-danger);
}
</style>
