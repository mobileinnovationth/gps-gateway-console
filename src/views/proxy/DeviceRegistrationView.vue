<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  type DeviceRegistrationPage,
  type DeviceRegistrationRow,
} from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import DataTable from "@/components/ui/DataTable.vue";
import FormField from "@/components/ui/FormField.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import StatCard from "@/components/ui/StatCard.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { tr } from "@/i18n";
import { downloadExcel, orDash } from "@/utils/format";
import DeviceRegistrationDrawer from "./DeviceRegistrationDrawer.vue";
import {
  ACTION_TONE,
  fetchAll,
  PAGE_SIZE,
  PAGE_SIZES,
  stamp,
} from "./registration";

type Row = DeviceRegistrationRow;

const headers = [
  { title: "devReg.col.device", key: "serialNo", sortable: false },
  { title: "devReg.col.deviceId", key: "deviceId", sortable: false },
  { title: "col.category", key: "categoryId", sortable: false },
  { title: "col.proxy", key: "proxyCode", sortable: false },
  { title: "regRef", key: "regRef", sortable: false },
  { title: "devReg.col.lastAction", key: "lastAction", sortable: false },
  { title: "devReg.col.registeredAt", key: "registeredAt", sortable: false },
  { title: "col.updatedAt", key: "updatedAt", sortable: false },
  { title: "", key: "view", sortable: false, align: "end" as const },
];

const exportHeaders = [
  { title: "col.serialNo", key: "serialNo" },
  { title: "col.plateNo", key: "plateNo" },
  { title: "col.mId", key: "mId" },
  { title: "col.deviceId", key: "deviceId" },
  { title: "col.imei", key: "imeiNo" },
  { title: "col.category", key: "categoryId" },
  { title: "col.proxy", key: "proxyCode" },
  { title: "regRef", key: "regRef" },
  { title: "devReg.col.lastAction", key: "lastAction" },
  { title: "devReg.col.registeredAt", key: "registeredAt" },
  { title: "devReg.col.registeredBy", key: "registeredBy" },
  { title: "col.updatedAt", key: "updatedAt" },
  { title: "devReg.col.updatedBy", key: "updatedBy" },
  { title: "devReg.payload", key: "payload" },
  { title: "Response", key: "response" },
];

const { t } = useI18n();
const { can, item: menuItem } = usePermission();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

const res = ref<DeviceRegistrationPage>();
const byProxy = ref<{ proxyCode: string; count: number }[]>([]);
const proxyCode = ref<string | null>(null);
const q = ref("");
/** Search text sent with the last load; Export uses the same filters */
const search = ref("");
const page = ref(1);
const pageSize = ref(PAGE_SIZE);

const rows = computed(() => res.value?.items ?? []);
const total = computed(() => res.value?.total ?? 0);
const allCount = computed(() =>
  byProxy.value.reduce((sum, p) => sum + p.count, 0),
);

const query = () => ({
  proxyCode: proxyCode.value ?? undefined,
  search: search.value || undefined,
});

async function load() {
  const r = await run(() =>
    deviceApi.registrations({
      ...query(),
      page: page.value,
      pageSize: pageSize.value,
    }),
  );
  if (!r) return;
  res.value = r;
  // Only page 1 carries the per-proxy counts
  if (r.byProxy) byProxy.value = r.byProxy;
}

/** New filters start again from page 1 (changing the page loads through the watch below) */
function apply() {
  search.value = (q.value ?? "").trim();
  if (page.value === 1) load();
  else page.value = 1;
}

function pickProxy(code: string | null) {
  proxyCode.value = code;
  apply();
}

onMounted(load);

// Paging by the user; a new page size comes with page 1 from the table
watch([page, pageSize], load);

const proxyItems = computed(() => [
  { title: t("devReg.allProxies"), value: null },
  ...byProxy.value.map((p) => ({ title: p.proxyCode, value: p.proxyCode })),
]);

// "All" + one card per proxy; the selected one is highlighted
const cards = computed(() => [
  {
    code: null as string | null,
    label: t("devReg.all"),
    count: allCount.value,
    on: proxyCode.value == null,
  },
  ...byProxy.value.map((p) => ({
    code: p.proxyCode as string | null,
    label: p.proxyCode,
    count: p.count,
    on: proxyCode.value === p.proxyCode,
  })),
]);

const filtered = computed(() => !!proxyCode.value || !!(q.value ?? "").trim());
function clearFilters() {
  proxyCode.value = null;
  q.value = "";
  apply();
}

// Detail drawer; a row is one device at one proxy
const drawer = ref(false);
const selected = ref<Row>();
const rowKey = (r: Row) => `${r.mId}:${r.proxyCode}`;
function openDetail(r: Row) {
  selected.value = r;
  drawer.value = true;
}
/** Key of the row open in the drawer, for the highlight */
const selectedKey = computed(() => (drawer.value && selected.value ? rowKey(selected.value) : undefined));
const tableHeaders = computed(() => headers.map((h) => ({ ...h, title: tr(h.title) })));

const exporting = ref(false);

async function exportExcel() {
  exporting.value = true;
  try {
    const f = query();
    const all = await run(() =>
      fetchAll((p, size) =>
        deviceApi.registrations({ ...f, page: p, pageSize: size }),
      ),
    );
    if (!all) return;
    await downloadExcel(
      `${menuItem.value?.name ?? "device-registration"}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
      exportHeaders.map((h) => ({ ...h, title: tr(h.title) })),
      all.map((r) => ({
        ...r,
        registeredAt: stamp(r.registeredAt),
        updatedAt: stamp(r.updatedAt),
      })),
    );
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>
      {{ t("devReg.subtitle") }}
      <router-link :to="{ name: 'proxy-device-registration-log' }">{{ t("menu.proxy-device-registration-log") }}</router-link>
    </template>
  </PageHeader>

  <div class="page-stack">
    <section class="stats" :aria-label="t('devReg.perProxy')">
      <StatCard
        v-for="c in cards"
        :key="c.code ?? 'all'"
        :label="c.label"
        :value="c.count"
        :pressed="c.on"
        @click="pickProxy(c.code)"
      />
    </section>

    <BaseCard :label="t('common.filters')">
      <div class="filters">
        <FormField :label="t('col.proxy')" class="filters__proxy">
          <v-select
            :model-value="proxyCode"
            :items="proxyItems"
            class="gw-field"
            density="compact"
            hide-details
            @update:model-value="pickProxy"
          />
        </FormField>
        <FormField :label="t('common.search')" class="filters__search">
          <v-text-field
            v-model="q"
            type="search"
            :placeholder="t('devReg.searchPlaceholder')"
            class="gw-field"
            density="compact"
            clearable
            hide-details
            @keyup.enter="apply"
            @click:clear="
              q = '';
              apply();
            "
          />
        </FormField>
        <BaseButton variant="primary" :loading="loading" @click="apply">{{ t("common.search") }}</BaseButton>
        <BaseButton v-if="filtered" @click="clearFilters">{{ t("devReg.clearFilters") }}</BaseButton>
      </div>
    </BaseCard>

    <BaseCard :label="t('common.results')" flush>
      <template #header>
        <span>
          <strong>{{ total.toLocaleString() }}</strong> {{ t("devReg.devices") }}
          <span class="muted">· {{ proxyCode ?? t("devReg.allProxies") }}</span>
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
      </template>

      <v-alert v-if="error" type="error" density="compact" class="ma-3">{{ error }}</v-alert>

      <DataTable
        v-model:page="page"
        v-model:items-per-page="pageSize"
        :headers="tableHeaders"
        :items="rows"
        :items-length="total"
        :item-value="rowKey"
        :selected="selectedKey"
        :loading="loading"
        :page-sizes="PAGE_SIZES"
        :no-data-text="t('devReg.noData')"
        :min-width="1000"
        small-headers
      >
        <template #item.serialNo="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.serialNo }}</span>
          <span class="cell-sub nowrap">{{ orDash(item.plateNo) }} · mId {{ item.mId }}</span>
        </template>
        <template #item.deviceId="{ item }">
          <span class="font-mono mono-sm nowrap">{{ item.deviceId || "—" }}</span>
          <span class="cell-sub font-mono nowrap">{{ orDash(item.imeiNo) }}</span>
        </template>
        <template #item.categoryId="{ value }">
          <span class="font-mono mono-sm">{{ orDash(value) }}</span>
        </template>
        <template #item.proxyCode="{ value }">
          <span class="font-mono proxy">{{ value }}</span>
        </template>
        <template #item.regRef="{ value }">
          <span class="font-mono regref">{{ value || "—" }}</span>
        </template>
        <template #item.lastAction="{ item }">
          <StatusBadge :tone="ACTION_TONE[(item as Row).lastAction]">{{ item.lastAction }}</StatusBadge>
        </template>
        <template v-for="k in ['registeredAt', 'updatedAt'] as const" :key="k" #[`item.${k}`]="{ item }">
          <span class="nowrap tabular">{{ stamp(item[k]) }}</span>
          <span class="cell-sub">{{ orDash(k === "registeredAt" ? item.registeredBy : item.updatedBy) }}</span>
        </template>
        <template #item.view="{ item }">
          <BaseButton size="xs" :aria-label="`${t('devReg.view')} ${item.proxyCode} ${item.serialNo}`" @click="openDetail(item)">
            {{ t("devReg.view") }}
          </BaseButton>
        </template>
      </DataTable>
    </BaseCard>

    <p class="footnote">{{ t("devReg.footnote") }}</p>

    <DeviceRegistrationDrawer v-model="drawer" :row="selected" />
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.stats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: var(--gw-space-2);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-3);
  align-items: flex-end;
}
.filters__proxy {
  flex: 0 1 180px;
}
.filters__search {
  flex: 1 1 320px;
}
.muted {
  color: var(--gw-text-3);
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
.regref {
  display: block;
  max-width: 220px;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
  word-break: break-all;
}
.footnote {
  margin: 0;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
</style>
