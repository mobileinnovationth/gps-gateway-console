<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  providerApi,
  type CategoryResponse,
  type ProviderDevice,
  type ProviderDeviceSummary,
} from "@/api";
import { useLoader } from "@/composables/useLoader";
import { usePermission } from "@/composables/usePermission";
import { downloadExcel, exportColumns } from "@/utils/format";

const PAGE_SIZE = 50;

const { t } = useI18n();
const { item: menuItem } = usePermission();
const { loading, error, run } = useLoader();

const providers = ref<CategoryResponse[]>([]);
const categoryId = ref<string>();
const devices = ref<ProviderDevice[]>([]);
const summary = ref<ProviderDeviceSummary>();

// ---- Filters (reset when the provider changes)
const q = ref("");
const model = ref("");
/** Summary card filter: "" = all, dlt = dltSendData, diw = diwSendData */
const sendFilter = ref<"" | "dlt" | "diw">("");
const page = ref(1);

async function load() {
  const id = categoryId.value;
  if (!id) return;
  const res = await run(() => providerApi.devices(id));
  if (!res || id !== categoryId.value) return;
  devices.value = res.devices;
  summary.value = res.summary;
}
function pick(id: string) {
  if (id === categoryId.value) return;
  categoryId.value = id;
  devices.value = [];
  summary.value = undefined;
  clearFilters();
  load();
}
function clearFilters() {
  q.value = "";
  model.value = "";
  sendFilter.value = "";
}

/** FEL rows carry deviceID / equipmentType; FEP rows only serialNumber */
const isFel = computed(() =>
  devices.value.length
    ? devices.value.some((d) => d.deviceID != null || d.equipmentType != null)
    : categoryId.value === "FEL",
);
const category = computed(() =>
  providers.value.find((p) => p.categoryId === categoryId.value),
);
const catLabel = computed(() =>
  category.value
    ? `${category.value.categoryName} (${category.value.categoryId})`
    : "",
);

const has = (v: unknown, s: string) =>
  !s || String(v ?? "").toLowerCase().includes(s.trim().toLowerCase());

const models = computed(() =>
  [...new Set(devices.value.map((d) => d.equipmentType).filter(Boolean))].sort(),
);
const modelItems = computed(() => [
  { title: t("providerView.allModels"), value: "" },
  ...models.value.map((m) => ({ title: m!, value: m! })),
]);

/** Search + model filter (what the summary cards count) */
const base = computed(() =>
  devices.value.filter(
    (d) =>
      (!model.value || d.equipmentType === model.value) &&
      (has(d.serialNumber, q.value) ||
        (isFel.value &&
          (has(d.deviceID, q.value) ||
            has(d.dltPlateNo, q.value) ||
            has(d.chassisNo, q.value)))),
  ),
);
const filtered = computed(() =>
  base.value.filter(
    (d) =>
      !sendFilter.value ||
      (sendFilter.value === "dlt" ? d.dltSendData : d.diwSendData),
  ),
);
const isFiltered = computed(
  () => !!(q.value || model.value || sendFilter.value),
);
watch([q, model, sendFilter], () => (page.value = 1));

// ---- Summary cards: the API summary when nothing narrows the list, else counted here
const cards = computed(() => {
  const narrowed = !!(q.value || model.value);
  const api = narrowed ? undefined : summary.value;
  const count = (f: (d: ProviderDevice) => boolean | undefined) =>
    base.value.filter(f).length;
  const all = {
    key: "" as const,
    label: t("providerView.card.all"),
    n: api?.total ?? base.value.length,
    sub: isFel.value ? t("providerView.card.fel") : t("providerView.card.fep"),
    color: undefined as string | undefined,
  };
  if (!isFel.value) return [all];
  return [
    all,
    {
      key: "dlt" as const,
      label: t("providerView.card.dlt"),
      n: api?.dltSend ?? count((d) => d.dltSendData),
      sub: "dltSendData",
      color: "success",
    },
    {
      key: "diw" as const,
      label: t("providerView.card.diw"),
      n: api?.diwSend ?? count((d) => d.diwSendData),
      sub: "diwSendData",
      color: "primary",
    },
  ];
});
const total = computed(() =>
  q.value || model.value
    ? devices.value.length
    : (summary.value?.total ?? devices.value.length),
);

// ---- Paging on the page
const pageCount = computed(() =>
  Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)),
);
const rows = computed(() =>
  filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
);

const felHeaders = computed(() =>
  [
    { title: "Serial Number", key: "serialNumber" },
    { title: "Device ID", key: "deviceID" },
    { title: t("providerView.col.model"), key: "equipmentType" },
    { title: t("providerView.col.plate"), key: "dltPlateNo" },
    { title: t("providerView.col.chassis"), key: "chassisNo" },
    { title: t("providerView.col.dlt"), key: "dltSendData" },
    { title: t("providerView.col.diw"), key: "diwSendData" },
  ].map((h) => ({ ...h, sortable: false })),
);
const fepHeaders = [
  { title: "#", key: "no", sortable: false, width: 64 },
  { title: "Serial Number", key: "serialNumber", sortable: false },
];
const fepRows = computed(() =>
  rows.value.map((d, i) => ({
    ...d,
    no: (page.value - 1) * PAGE_SIZE + i + 1,
  })),
);

const noPlate = (p?: string) => !p || p === "0000";

// ---- Export what the filters show, every field as the API sent it
async function exportExcel() {
  const out = filtered.value as unknown as Record<string, unknown>[];
  if (!out.length) return;
  await downloadExcel(
    `${menuItem.value?.name ?? "provider"}-${categoryId.value}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
    exportColumns([], out),
    out,
  );
}

onMounted(async () => {
  providers.value = (await run(providerApi.list)) ?? [];
  categoryId.value = providers.value[0]?.categoryId;
  await load();
});
</script>

<template>
  <div class="d-flex flex-column ga-4">
    <p class="text-medium-emphasis mb-0">{{ t("providerView.subtitle") }}</p>

    <div role="tablist" aria-label="Provider" class="d-flex flex-wrap ga-2">
      <button
        v-for="p in providers"
        :key="p.categoryId"
        type="button"
        role="tab"
        :aria-selected="p.categoryId === categoryId"
        class="tab"
        :class="{ 'tab--active': p.categoryId === categoryId }"
        @click="pick(p.categoryId)"
      >
        <span class="font-weight-bold">{{ p.categoryName }}</span>
        <span class="tab-id font-mono text-caption">{{ p.categoryId }}</span>
      </button>
    </div>

    <div class="cards">
      <button
        v-for="c in cards"
        :key="c.key"
        type="button"
        class="stat"
        :class="{ 'stat--active': sendFilter === c.key }"
        :aria-pressed="sendFilter === c.key"
        @click="sendFilter = sendFilter === c.key ? '' : c.key"
      >
        <span class="text-body-2 text-medium-emphasis">{{ c.label }}</span>
        <span class="stat-n" :class="c.color && `text-${c.color}`">{{
          c.n.toLocaleString()
        }}</span>
        <span class="text-caption text-medium-emphasis">{{ c.sub }}</span>
      </button>
    </div>

    <v-card>
      <v-card-text class="d-flex flex-wrap align-end ga-3">
        <div class="filter-q">
          <div class="text-body-2 text-medium-emphasis mb-1">
            {{ t("providerView.search") }}
          </div>
          <v-text-field
            v-model="q"
            :placeholder="
              isFel ? t('providerView.searchFel') : 'serialNumber'
            "
            variant="outlined"
            density="compact"
            prepend-inner-icon="mdi-magnify"
            clearable
            hide-details
          />
        </div>
        <div v-if="isFel" class="filter-model">
          <div class="text-body-2 text-medium-emphasis mb-1">
            {{ t("providerView.model") }}
          </div>
          <v-select
            v-model="model"
            :items="modelItems"
            density="compact"
            hide-details
          />
        </div>
        <v-btn variant="outlined" height="40" :loading="loading" @click="load">
          {{ t("providerView.reload") }}
        </v-btn>
      </v-card-text>
    </v-card>

    <v-card>
      <v-card-text class="d-flex flex-wrap align-center justify-space-between ga-2">
        <div class="text-body-2">
          <i18n-t keypath="providerView.showing" scope="global" tag="span">
            <template #n
              ><strong>{{ filtered.length.toLocaleString() }}</strong></template
            >
            <template #total>{{ total.toLocaleString() }}</template>
          </i18n-t>
          <span class="text-medium-emphasis"> · {{ catLabel }}</span>
        </div>
        <div class="d-flex align-center ga-2">
          <v-btn
            v-if="isFiltered"
            variant="text"
            color="primary"
            size="small"
            @click="clearFilters"
          >
            {{ t("providerView.clearFilters") }}
          </v-btn>
          <v-btn
            variant="outlined"
            size="small"
            data-tour="export"
            :disabled="!filtered.length"
            @click="exportExcel"
          >
            Export Excel
          </v-btn>
        </div>
      </v-card-text>

      <v-alert
        v-if="error"
        type="error"
        variant="tonal"
        density="compact"
        class="mx-4 mb-2"
        >{{ error }}</v-alert
      >

      <v-data-table
        v-if="isFel"
        :headers="felHeaders"
        :items="rows"
        :items-per-page="-1"
        :loading="loading"
        :no-data-text="t('providerView.noData')"
        density="comfortable"
        class="rows"
        hide-default-footer
        hover
      >
        <template #item.serialNumber="{ value }">
          <span class="font-mono text-body-2 text-no-wrap">{{ value }}</span>
        </template>
        <template #item.deviceID="{ item }">
          <div class="font-mono text-body-2 text-no-wrap">
            {{ item.deviceID || "—" }}
          </div>
          <div class="font-mono text-caption text-medium-emphasis">
            {{ item.accountID }}
          </div>
        </template>
        <template #item.equipmentType="{ value }">
          <span class="text-no-wrap">{{ value || "—" }}</span>
        </template>
        <template #item.dltPlateNo="{ value }">
          <v-chip
            v-if="noPlate(value)"
            size="small"
            variant="tonal"
            color="warning"
            class="font-weight-bold"
          >
            {{ value || "—" }}
          </v-chip>
          <span v-else class="text-no-wrap">{{ value }}</span>
        </template>
        <template #item.chassisNo="{ value }">
          <span class="font-mono text-body-2">{{ value || "—" }}</span>
        </template>
        <template #item.dltSendData="{ value }">
          <v-chip
            v-if="value"
            size="small"
            variant="tonal"
            color="success"
            class="font-weight-bold"
            >{{ t("providerView.on") }}</v-chip
          >
          <span v-else class="text-body-2 text-disabled">{{
            t("providerView.off")
          }}</span>
        </template>
        <template #item.diwSendData="{ value }">
          <v-chip
            v-if="value"
            size="small"
            variant="tonal"
            color="success"
            class="font-weight-bold"
            >{{ t("providerView.on") }}</v-chip
          >
          <span v-else class="text-body-2 text-disabled">{{
            t("providerView.off")
          }}</span>
        </template>
      </v-data-table>

      <template v-else>
        <v-data-table
          :headers="fepHeaders"
          :items="fepRows"
          :items-per-page="-1"
          :loading="loading"
          :no-data-text="t('providerView.noData')"
          density="comfortable"
          class="rows"
          hide-default-footer
          hover
        >
          <template #item.no="{ value }">
            <span class="text-medium-emphasis tabular">{{ value }}</span>
          </template>
          <template #item.serialNumber="{ value }">
            <span class="font-mono text-body-2">{{ value }}</span>
          </template>
        </v-data-table>
        <div class="fep-note text-caption text-medium-emphasis">
          {{ t("providerView.fepNote") }}
        </div>
      </template>

      <v-divider />
      <v-card-text class="d-flex flex-wrap align-center ga-3">
        <span class="text-body-2 text-medium-emphasis">
          {{ t("providerView.page", { page, size: PAGE_SIZE }) }}
        </span>
        <v-spacer />
        <v-pagination
          v-model="page"
          :length="pageCount"
          :total-visible="5"
          density="comfortable"
          variant="outlined"
          active-color="primary"
          size="small"
        />
      </v-card-text>
    </v-card>

    <p class="text-caption text-medium-emphasis mb-0">
      {{ t("providerView.footnote") }}
    </p>
  </div>
</template>

<style scoped>
.tab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-height: 52px;
  min-width: 180px;
  padding: 8px 16px;
  border-radius: 10px;
  text-align: left;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
}
.tab-id {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.tab--active {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.06);
  color: rgb(var(--v-theme-primary));
}
.tab--active .tab-id {
  color: rgb(var(--v-theme-primary));
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}
.stat {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 14px 16px;
  text-align: left;
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.stat--active {
  border: 2px solid rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 3px rgba(var(--v-theme-primary), 0.12);
}
.stat-n {
  font-size: 26px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.filter-q {
  flex: 2 1 280px;
}
.filter-model {
  flex: 1 1 200px;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
.rows :deep(td) {
  vertical-align: top;
  padding-top: 10px !important;
  padding-bottom: 10px !important;
}
.fep-note {
  padding: 10px 16px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
