<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  providerApi,
  type DeviceFELite,
  type DeviceFEPro,
  type DeviceMasterResponse,
  type DeviceMasterSaveRequest,
  type DevicesResponse,
} from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import DataTable from "@/components/ui/DataTable.vue";
import FormField from "@/components/ui/FormField.vue";
import IconButton from "@/components/ui/IconButton.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SearchInput from "@/components/ui/SearchInput.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import SideDrawer from "@/components/ui/SideDrawer.vue";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { useNotify } from "@/composables/useNotify";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { downloadExcel } from "@/utils/format";

type Status = "active" | "pending" | "deleted";
type Filter = "all" | Status;
type Row = DevicesResponse & {
  tmCount?: number;
  statusKey: Status;
  status: string;
};
type AddCheck = { kind: "new" } | { kind: "reopen" | "exists"; row: Row };
type ProviderDevice = DeviceFELite | DeviceFEPro;
type Panel = "add" | "update" | "duplicate" | "delete" | "restore";

// FEP devices (D1DLT_MDL) have no accountID / deviceID
const NO_ACCOUNT_CATEGORY = "FEP";
const isFEL = (d: ProviderDevice): d is DeviceFELite => "accountID" in d;

const STATUS_TONE: Record<Status, BadgeTone> = {
  active: "success",
  pending: "warning",
  deleted: "neutral",
};
const TAG_TONE: Record<AddCheck["kind"], BadgeTone> = {
  new: "primary",
  reopen: "warning",
  exists: "neutral",
};
// Result of checking the picked box against master: note color and dot
const CHECK_TONE: Record<AddCheck["kind"], "primary" | "warning" | "danger"> = {
  new: "primary",
  reopen: "warning",
  exists: "danger",
};

const assignRoute = { name: "proxy-assign-destination" };

const { t } = useI18n();
const heading = usePageHeading();
const master = ref<DeviceMasterResponse>();
// null while the destination count API is unavailable
const destCounts = ref<Record<number, number> | null>(null);
const filter = ref<Filter>("all");
// Quick search over every column, as before the redesign (v-data-table search)
const query = ref("");
// Rows per page: 10 by default, 10/25/50/100/All to pick (as Vuetify's footer did)
const PAGE_SIZES = [10, 25, 50, 100, -1];
const pageSize = ref(10);
const { loading, error, run } = useLoader();
const notify = useNotify();
const { can, item: menuItem } = usePermission();

const allRows = computed<Row[]>(() =>
  (master.value?.devices ?? []).map((d) => {
    const tmCount = destCounts.value
      ? (destCounts.value[d.mId] ?? 0)
      : undefined;
    const statusKey: Status = d.deleted
      ? "deleted"
      : tmCount === 0
        ? "pending"
        : "active";
    // status holds the label so Excel export uses the shown text
    return {
      ...d,
      tmCount,
      statusKey,
      status: t(`master.status.${statusKey}`),
    };
  }),
);

const matches = (r: Row, f: Filter) =>
  f === "all" || (f === "active" ? !r.deleted : r.statusKey === f);

const filters = computed(() =>
  (["all", "active", "pending", "deleted"] as const).map((value) => ({
    value,
    label: t(`master.filter.${value}`),
    count: allRows.value.filter((r) => matches(r, value)).length,
    disabled: value === "pending" && !destCounts.value,
  })),
);

const rows = computed(() => {
  const q = query.value.trim().toLowerCase();
  return allRows.value.filter((r) => matches(r, filter.value) && (!q || searchText(r).includes(q)));
});

/** What the search looks in: every column shown, with the lines under them (mId, province) */
const searchText = (r: Row) =>
  [r.serialNo, r.mId, r.categoryId, r.plateNo, r.provinceName, r.GPSModelName, r.tmCount, r.status]
    .filter((v) => v != null && v !== "")
    .join(" ")
    .toLowerCase();

const dataHeaders = computed(() => [
  { title: t("col.serial"), key: "serialNo" },
  { title: t("col.category"), key: "categoryId" },
  { title: t("col.plateNo"), key: "plateNo" },
  { title: t("col.gpsModel"), key: "GPSModelName" },
  { title: t("col.destinations"), key: "tmCount" },
  { title: t("col.status"), key: "status" },
]);
const rowActions = computed(
  () => can("update") || can("duplicate") || can("delete"),
);
const headers = computed(() =>
  rowActions.value
    ? [
        ...dataHeaders.value,
        {
          title: t("common.actions"),
          key: "actions",
          sortable: false,
          align: "end" as const,
        },
      ]
    : dataHeaders.value,
);

// The API reports partial failures per section
const sectionErrors = computed(() => {
  const m = master.value;
  if (!m) return [];
  return [
    ["Devices", m.devicesError],
    ["Categories", m.categoriesError],
    ["GPS models", m.gpsModelsError],
    ["Provinces", m.provincesError],
  ].filter(([, e]) => e);
});

async function load() {
  const [m, counts] = await Promise.all([
    run(deviceApi.master),
    deviceApi.masterDestinationCounts().catch(() => null),
  ]);
  master.value = m;
  destCounts.value = counts;
}

const exporting = ref(false);
async function exportExcel() {
  exporting.value = true;
  try {
    await downloadExcel(
      `${menuItem.value?.name ?? "master"}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`,
      dataHeaders.value,
      rows.value as unknown as Record<string, unknown>[],
    );
  } finally {
    exporting.value = false;
  }
}

// ---- Side panel: Add / Update / Duplicate / Delete / Restore ----

const panel = ref<Panel | null>(null);
const target = ref<Row>();
const saving = ref(false);
// The row open in the panel is highlighted in the table
const selectedId = computed(() =>
  panel.value && panel.value !== "add" ? target.value?.mId : undefined,
);

// Add: pick a category, then a device from its provider (POST /provider/device)
const addCat = ref("");
const providerDevices = ref<Record<string, ProviderDevice[]>>({});
const providerErrors = ref<Record<string, string>>({});
const providerPending = ref<Record<string, boolean>>({});
const providerQuery = ref("");
const picked = ref<ProviderDevice>();
// Provider lists can be long, so rows are shown a page at a time
const PROVIDER_PAGE = 100;
const providerLimit = ref(PROVIDER_PAGE);
const providerLoading = computed(() => !!providerPending.value[addCat.value]);

watch(providerQuery, () => (providerLimit.value = PROVIDER_PAGE));

const blankForm = (): DeviceMasterSaveRequest => ({
  serialNo: "",
  categoryId: "",
  GPSModelCode: null,
  plateNo: "",
  provinceCode: null,
  accountId: "",
  deviceId: "",
  chassis: "",
  imeiNo: "",
});
const form = reactive(blankForm());

function fillForm(d?: DevicesResponse) {
  Object.assign(
    form,
    blankForm(),
    d && {
      serialNo: d.serialNo,
      categoryId: d.categoryId,
      GPSModelCode: d.GPSModelCode,
      plateNo: d.plateNo,
      provinceCode: d.provinceCode,
      accountId: d.accountId,
      deviceId: d.deviceId,
      chassis: d.chassis,
      imeiNo: d.imeiNo,
    },
  );
}

const gpsModels = computed(() =>
  (master.value?.gpsModels ?? []).filter(
    (m) => m.categoryId === form.categoryId,
  ),
);
// Required by POST /device/master/upsert: serialNo, categoryId, GPSModelCode, provinceCode
const formValid = computed(
  () =>
    !!form.serialNo.trim() &&
    !!form.categoryId &&
    form.GPSModelCode != null &&
    form.provinceCode != null,
);

const bySerial = computed(
  () => new Map(allRows.value.map((r) => [r.serialNo, r])),
);
const findSerial = (serial: string) => bySerial.value.get(serial);

function openAdd() {
  panel.value = "add";
  target.value = undefined;
  fillForm();
  pickCategory(master.value?.categories[0]?.categoryId ?? "");
  providerDevices.value = {};
  providerErrors.value = {};
  // Each category shows its list as soon as its own request finishes
  for (const { categoryId: id } of master.value?.categories ?? []) {
    providerPending.value[id] = true;
    providerApi
      .devices(id)
      .then(
        (res) =>
          (providerDevices.value[id] = res.devices as ProviderDevice[]),
      )
      .catch(
        (e) =>
          (providerErrors.value[id] =
            e instanceof Error ? e.message : String(e)),
      )
      .finally(() => (providerPending.value[id] = false));
  }
}

function pickCategory(id: string) {
  addCat.value = id;
  providerQuery.value = "";
  providerLimit.value = PROVIDER_PAGE;
  picked.value = undefined;
  fillForm();
}

const tagOf = (serial: string): AddCheck["kind"] => {
  const row = findSerial(serial);
  return !row ? "new" : row.deleted ? "reopen" : "exists";
};

const providerRows = computed(() => {
  const q = providerQuery.value.trim().toLowerCase();
  return (providerDevices.value[addCat.value] ?? [])
    .filter((d) => {
      const text = isFEL(d)
        ? `${d.serialNumber} ${d.deviceID} ${d.dltPlateNo}`
        : d.serialNumber;
      return !q || text.toLowerCase().includes(q);
    })
    .map((d) => ({
      device: d,
      tag: tagOf(d.serialNumber),
      sub: isFEL(d)
        ? [`${d.accountID} / ${d.deviceID}`, d.dltPlateNo]
            .filter(Boolean)
            .join(" · ")
        : addCat.value,
    }));
});
const visibleProviderRows = computed(() =>
  providerRows.value.slice(0, providerLimit.value),
);

function pickDevice(d: ProviderDevice) {
  // A box already active in master can't be added (use Update)
  if (tagOf(d.serialNumber) === "exists") return;
  picked.value = d;
  const row = findSerial(d.serialNumber);
  if (row?.deleted) return fillForm(row);
  // New device: prefill what the provider knows
  fillForm();
  Object.assign(form, {
    serialNo: d.serialNumber,
    imeiNo: d.serialNumber,
    categoryId: addCat.value,
  });
  if (isFEL(d))
    Object.assign(form, {
      accountId: d.accountID,
      deviceId: d.deviceID,
      plateNo: d.dltPlateNo,
      chassis: d.chassisNo,
    });
}

function openRestore(row: Row) {
  panel.value = "restore";
  target.value = row;
  fillForm(row);
}

const showAccountFields = computed(
  () => form.categoryId !== NO_ACCOUNT_CATEGORY,
);

function openUpdate(row: Row) {
  panel.value = "update";
  target.value = row;
  fillForm(row);
}

// Duplicate: copy the vehicle data into a new device; the Serial must be unique so it starts empty
function openDuplicate(row: Row) {
  panel.value = "duplicate";
  target.value = row;
  fillForm(row);
  form.serialNo = "";
}

function openDelete(row: Row) {
  panel.value = "delete";
  target.value = row;
}

function close() {
  panel.value = null;
  target.value = undefined;
}

// The device list from /device/master includes deleted devices, so the check runs on it
const addCheck = computed<AddCheck | null>(() => {
  if (!picked.value) return null;
  const row = findSerial(picked.value.serialNumber);
  if (!row) return { kind: "new" };
  return { kind: row.deleted ? "reopen" : "exists", row };
});

const serialChanged = computed(
  () =>
    panel.value === "update" &&
    !!target.value &&
    form.serialNo.trim() !== target.value.serialNo,
);
const serialTaken = computed(
  () =>
    (serialChanged.value || panel.value === "duplicate") &&
    !!findSerial(form.serialNo.trim()),
);

// Delete is a soft delete, allowed only once the device sends to no destination.
// Without the count API the number is unknown, so Delete stays off.
const deleteState = computed<"ok" | "blocked" | "unknown">(() => {
  const n = target.value?.tmCount;
  return n === undefined ? "unknown" : n > 0 ? "blocked" : "ok";
});

const view = computed(() => {
  const d = target.value;
  const steps: [string, string][] = [];
  const v = {
    title: "",
    sub: "",
    ok: "",
    okDisabled: false,
    danger: false,
    showForm: false,
    formHint: "",
    next: "",
    steps,
  };
  const nextInstall = t("master.next.install");

  if (panel.value === "add") {
    Object.assign(v, {
      title: t("common.add"),
      sub: t("master.add.sub"),
      ok: t("master.add.ok"),
    });
    const c = addCheck.value;
    if (!c || c.kind === "exists") v.okDisabled = true;
    else if (c.kind === "new") {
      Object.assign(v, {
        showForm: true,
        formHint:
          addCat.value === NO_ACCOUNT_CATEGORY
            ? t("master.form.hintNewNoAccount", { category: addCat.value })
            : t("master.form.hintNew"),
        next: nextInstall,
      });
      steps.push([
        t("master.step.add"),
        t("master.step.addDetail", {
          serial: form.serialNo,
          category: addCat.value,
        }),
      ]);
    } else {
      Object.assign(v, {
        showForm: true,
        formHint: t("master.form.hintReopen"),
        next: nextInstall,
        ok: t("master.add.okReopen"),
      });
      steps.push([
        t("master.step.reopen"),
        t("master.step.reopenDetail", { mId: c.row.mId }),
      ]);
    }
  } else if (panel.value === "restore" && d) {
    Object.assign(v, {
      title: t("master.restore.title"),
      sub: t("master.restore.sub", { serial: d.serialNo, mId: d.mId }),
      showForm: true,
      formHint: t("master.form.hintRestore"),
      ok: t("master.add.okReopen"),
      next: t("master.next.restore"),
    });
    steps.push([
      t("master.step.reopen"),
      t("master.step.restoreDetail", { mId: d.mId }),
    ]);
    steps.push([
      t("master.step.destinations"),
      t("master.step.destinationsDetail"),
    ]);
  } else if (panel.value === "update" && d) {
    Object.assign(v, {
      title: t("common.update"),
      sub: `${d.serialNo} · mId ${d.mId}`,
      showForm: true,
      formHint: t("master.form.hintUpdate"),
      ok: t("master.update.ok"),
    });
    if (serialTaken.value) v.okDisabled = true;
    else if (serialChanged.value) {
      steps.push([
        t("master.step.newDevice"),
        t("master.step.newDeviceDetail", {
          serial: form.serialNo.trim(),
          mId: d.mId,
        }),
      ]);
      v.next = t("master.next.swap", { serial: d.serialNo });
      v.ok = t("master.update.okNewDevice");
    } else steps.push([t("master.step.update"), t("master.step.updateDetail")]);
  } else if (panel.value === "duplicate" && d) {
    Object.assign(v, {
      title: t("common.duplicate"),
      sub: t("master.duplicate.sub", { serial: d.serialNo, mId: d.mId }),
      showForm: true,
      formHint: t("master.form.hintDuplicate"),
      ok: t("master.duplicate.ok"),
      next: t("master.next.install"),
    });
    if (!form.serialNo.trim() || serialTaken.value) v.okDisabled = true;
    else
      steps.push([
        t("master.step.add"),
        t("master.step.addDetail", {
          serial: form.serialNo.trim(),
          category: form.categoryId,
        }),
      ]);
  } else if (panel.value === "delete" && d) {
    Object.assign(v, {
      title: t("common.delete"),
      sub: t("master.delete.sub"),
      danger: true,
      ok: t("master.delete.ok"),
    });
    if (deleteState.value === "ok")
      steps.push([t("master.step.delete"), t("master.step.deleteDetail")]);
    else v.okDisabled = true;
  }

  if (v.showForm && !formValid.value) v.okDisabled = true;
  return v;
});

async function confirm() {
  const d = target.value;
  const c = addCheck.value;
  const body = {
    ...form,
    serialNo: form.serialNo.trim(),
    plateNo: form.plateNo.trim(),
  };
  saving.value = true;
  try {
    if (panel.value === "add") {
      await (c?.kind === "reopen"
        ? deviceApi.masterReopen(c.row.mId, body)
        : deviceApi.masterCreate(body));
    } else if (panel.value === "restore" && d)
      await deviceApi.masterReopen(d.mId, body);
    else if (panel.value === "update" && d)
      await deviceApi.masterUpdate(d.mId, body);
    else if (panel.value === "duplicate") await deviceApi.masterCreate(body);
    else if (panel.value === "delete" && d) await deviceApi.masterDelete(d.mId);
    notify.success(t("master.success", { action: view.value.title }));
    close();
    await load();
  } catch (e) {
    notify.error(e);
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>
      <i18n-t keypath="master.desc" scope="global">
        <template #link>
          <router-link :to="assignRoute">Assign Destination</router-link>
        </template>
      </i18n-t>
    </template>
    <template #actions>
      <BaseButton icon="mdi-refresh" :loading="loading" @click="load">{{ t("common.refresh") }}</BaseButton>
      <BaseButton
        v-if="can('export')"
        data-tour="export"
        icon="mdi-tray-arrow-down"
        :disabled="!rows.length"
        :loading="exporting"
        @click="exportExcel"
      >
        {{ t("common.export") }}
      </BaseButton>
      <BaseButton v-if="can('add')" data-tour="add" variant="primary" icon="mdi-plus" @click="openAdd">
        {{ t("common.add") }}
      </BaseButton>
    </template>
  </PageHeader>

  <div class="master">
    <section class="master__list" :aria-label="t('master.listLabel')">
      <div class="master__toolbar">
        <SearchInput
          v-model="query"
          :label="t('common.search')"
          class="master__search"
        />
        <SegmentedFilter v-model="filter" :options="filters" :label="t('col.status')" />
      </div>

      <div v-if="sectionErrors.length || error || !destCounts" class="master__alerts">
        <v-alert
          v-for="[name, e] in sectionErrors"
          :key="name"
          type="warning"
          density="compact"
        >
          {{ name }}: {{ e }}
        </v-alert>
        <v-alert v-if="error" type="error" density="compact">{{ error }}</v-alert>
        <v-alert v-if="master && !destCounts" type="info" density="compact">
          {{ t("master.noCountApi") }}
        </v-alert>
      </div>

      <DataTable
        :headers="headers"
        :items="rows"
        v-model:items-per-page="pageSize"
        item-value="mId"
        :page-sizes="PAGE_SIZES"
        :loading="loading"
        :selected="selectedId"
      >
        <template #item.serialNo="{ item }">
          <span class="font-mono">{{ item.serialNo }}</span>
          <span class="cell-sub">mId {{ item.mId }}</span>
        </template>
        <template #item.plateNo="{ item }">
          {{ item.plateNo || "-" }}
          <span class="cell-sub">{{ item.provinceName }}</span>
        </template>
        <template #item.tmCount="{ item }">
          <span v-if="item.tmCount === undefined || (item.deleted && !item.tmCount)">—</span>
          <router-link v-else :to="assignRoute" class="dest-link">
            {{ item.tmCount ? t("master.destCount", { n: item.tmCount }) : t("master.notSet") }}
          </router-link>
        </template>
        <template #item.status="{ item }">
          <StatusBadge :tone="STATUS_TONE[item.statusKey as Status]">{{ item.status }}</StatusBadge>
        </template>
        <template #item.actions="{ item }">
          <div class="row-actions">
            <template v-if="!item.deleted">
              <IconButton
                v-if="can('update')"
                icon="mdi-pencil-outline"
                :label="`${t('common.update')} ${item.serialNo}`"
                :tip="t('common.update')"
                @click="openUpdate(item)"
              />
              <IconButton
                v-if="can('duplicate')"
                icon="mdi-content-copy"
                :label="`${t('common.duplicate')} ${item.serialNo}`"
                :tip="t('common.duplicate')"
                @click="openDuplicate(item)"
              />
              <IconButton
                v-if="can('delete')"
                icon="mdi-delete-outline"
                tone="danger"
                :label="`${t('common.delete')} ${item.serialNo}`"
                :tip="t('common.delete')"
                @click="openDelete(item)"
              />
            </template>
            <BaseButton
              v-else-if="can('update')"
              variant="outline-primary"
              size="sm"
              icon="mdi-restore"
              :aria-label="t('master.restore.aria', { serial: item.serialNo })"
              @click="openRestore(item)"
            >
              {{ t("master.restore.title") }}
            </BaseButton>
          </div>
        </template>
      </DataTable>
    </section>

    <SideDrawer v-if="panel" :title="view.title" :subtitle="view.sub" @close="close">
      <template v-if="panel === 'add'">
        <!-- 1. Category -->
        <div class="block">
          <span id="master-step1" class="step-label">
            <span class="step-num" aria-hidden="true">1</span>{{ t("master.add.pickCategory") }}
            <span class="step-src">{{ t("master.add.categorySource") }}</span>
          </span>
          <div class="cat-grid" role="radiogroup" aria-labelledby="master-step1">
            <button
              v-for="c in master?.categories ?? []"
              :key="c.categoryId"
              type="button"
              role="radio"
              :aria-checked="addCat === c.categoryId"
              :class="['cat-option', { 'cat-option--on': addCat === c.categoryId }]"
              @click="pickCategory(c.categoryId)"
            >
              <span class="font-mono cat-option__id">{{ c.categoryId }}</span>
              <span class="cat-option__name">
                {{ c.categoryName }}
                <template v-if="providerDevices[c.categoryId]">
                  · {{ t("master.add.deviceCount", { n: providerDevices[c.categoryId].length }) }}
                </template>
                <v-progress-circular
                  v-else-if="providerPending[c.categoryId]"
                  indeterminate
                  size="12"
                  width="2"
                  class="ms-1"
                  :aria-label="t('master.add.loading')"
                />
              </span>
            </button>
          </div>
        </div>

        <!-- 2. Device from the provider -->
        <div class="block">
          <span id="master-step2" class="step-label">
            <span class="step-num" aria-hidden="true">2</span>{{ t("master.add.pickDevice") }}
            <span class="step-src">{{ t("master.add.deviceSource", { body: `{ categoryId: "${addCat}" }` }) }}</span>
          </span>
          <SearchInput
            v-model="providerQuery"
            :label="t('master.searchSerial')"
            :placeholder="t('master.add.searchDevice')"
            :disabled="providerLoading"
          />
          <v-alert v-if="providerErrors[addCat]" type="error" density="compact">
            {{ providerErrors[addCat] }}
          </v-alert>
          <div v-if="providerLoading" class="option-list" aria-busy="true">
            <v-progress-linear indeterminate color="primary" />
            <div class="option-list__msg">{{ t("master.add.loading") }}</div>
            <v-skeleton-loader v-for="i in 4" :key="i" type="list-item-two-line" />
          </div>
          <ul v-else class="option-list" role="listbox" aria-labelledby="master-step2">
            <li
              v-for="r in visibleProviderRows"
              :key="r.device.serialNumber"
              role="option"
              :aria-selected="picked?.serialNumber === r.device.serialNumber"
              :aria-disabled="r.tag === 'exists'"
              :tabindex="r.tag === 'exists' ? -1 : 0"
              :class="[
                'option',
                {
                  'option--on': picked?.serialNumber === r.device.serialNumber,
                  'option--off': r.tag === 'exists',
                },
              ]"
              @click="pickDevice(r.device)"
              @keydown.enter.prevent="pickDevice(r.device)"
              @keydown.space.prevent="pickDevice(r.device)"
            >
              <span class="option__text">
                <span class="font-mono option__serial">{{ r.device.serialNumber }}</span>
                <span class="option__sub">{{ r.sub }}</span>
              </span>
              <StatusBadge :tone="TAG_TONE[r.tag]">{{ t(`master.add.tag.${r.tag}`) }}</StatusBadge>
            </li>
            <li v-if="!providerRows.length" class="option-list__msg">{{ t("master.add.noDevices") }}</li>
            <li v-if="providerRows.length > providerLimit" class="option-list__more">
              <v-btn variant="text" color="primary" size="small" @click="providerLimit += PROVIDER_PAGE">
                {{ t("master.add.loadMore", { shown: visibleProviderRows.length, total: providerRows.length }) }}
              </v-btn>
            </li>
          </ul>
          <span class="hint">
            {{ t("master.add.providerHint", { n: providerDevices[addCat]?.length ?? 0, category: addCat }) }}
          </span>
        </div>

        <!-- Result of checking the picked box against master -->
        <div v-if="addCheck" :class="['note', `note--${CHECK_TONE[addCheck.kind]}`]" role="status">
          <span class="note__dot" aria-hidden="true" />
          <div class="note__body">
            <template v-if="addCheck.kind === 'new'">
              <div class="note__title">{{ t("master.checkNew.title") }}</div>
              <div class="note__text">{{ t("master.checkNew.text") }}</div>
            </template>
            <template v-else-if="addCheck.kind === 'reopen'">
              <div class="note__title">{{ t("master.checkReopen.title") }}</div>
              <div class="note__text">{{ t("master.checkReopen.text", { mId: addCheck.row.mId }) }}</div>
            </template>
            <template v-else>
              <div class="note__title">{{ t("master.checkExists.title") }}</div>
              <div class="note__text">{{ t("master.checkExists.text", { mId: addCheck.row.mId }) }}</div>
              <BaseButton v-if="can('update')" size="xs" class="note__action" @click="openUpdate(addCheck.row)">
                {{ t("common.update") }}
              </BaseButton>
            </template>
          </div>
        </div>
      </template>

      <template v-if="panel === 'delete' && target">
        <div class="summary-box">
          <div class="font-mono summary-box__serial">{{ target.serialNo }}</div>
          <div class="summary-box__sub">mId {{ target.mId }} · {{ target.plateNo }} {{ target.provinceName }}</div>
        </div>
        <div v-if="deleteState === 'blocked'" class="warn-box" role="status">
          <div class="warn-box__title">{{ t("master.delete.blockedTitle", { n: target.tmCount }) }}</div>
          <i18n-t keypath="master.delete.blockedText" scope="global" tag="div">
            <template #link>
              <router-link :to="assignRoute" class="warn-box__link">Assign Destination</router-link>
            </template>
          </i18n-t>
        </div>
        <div v-else-if="deleteState === 'unknown'" class="warn-box" role="status">
          {{ t("master.delete.unknown") }}
        </div>
        <div v-else class="plain-text">{{ t("master.delete.allowed") }}</div>
      </template>

      <template v-if="view.showForm">
        <div class="form-head">
          <span class="form-head__title">{{ t("master.form.title") }}</span>
          <span class="hint">{{ view.formHint }}</span>
        </div>
        <template v-if="panel === 'update' && target">
          <FormField :label="t('col.serial')" required>
            <v-text-field
              v-model="form.serialNo"
              :class="['gw-field', 'font-mono', { 'field--changed': serialChanged }]"
              density="compact"
              :error-messages="serialTaken ? t('master.serialTaken') : undefined"
              hide-details="auto"
            />
          </FormField>
          <div v-if="serialChanged && !serialTaken" class="note note--warning" role="status">
            <span class="note__dot" aria-hidden="true" />
            <div class="note__body">
              <div class="note__title">{{ t("master.serialChanged.title") }}</div>
              <div class="note__text">{{ t("master.serialChanged.text", { serial: target.serialNo }) }}</div>
            </div>
          </div>
        </template>
        <FormField v-else-if="panel === 'duplicate'" :label="t('master.duplicate.newSerial')" required>
          <v-text-field
            v-model="form.serialNo"
            class="gw-field font-mono"
            density="compact"
            autofocus
            :error-messages="serialTaken ? t('master.serialTaken') : undefined"
            hide-details="auto"
          />
        </FormField>
        <div class="form-grid">
          <FormField :label="t('col.category')" required>
            <v-select
              v-model="form.categoryId"
              :items="master?.categories ?? []"
              item-title="categoryId"
              item-value="categoryId"
              class="gw-field"
              density="compact"
              :disabled="panel === 'add'"
              hide-details
              @update:model-value="form.GPSModelCode = null"
            />
          </FormField>
          <FormField :label="t('col.gpsModel')" required>
            <v-select
              v-model="form.GPSModelCode"
              :items="gpsModels"
              item-title="gpsModelName"
              item-value="gpsModelCode"
              class="gw-field"
              density="compact"
              hide-details
            />
          </FormField>
          <FormField :label="t('master.form.plateNo')">
            <v-text-field
              v-model="form.plateNo"
              :placeholder="t('master.form.platePlaceholder')"
              class="gw-field"
              density="compact"
              hide-details
            />
          </FormField>
          <FormField :label="t('master.form.province')" required>
            <v-autocomplete
              v-model="form.provinceCode"
              :items="master?.provinces ?? []"
              item-title="provinceName"
              item-value="provinceId"
              class="gw-field"
              density="compact"
              hide-details
            />
          </FormField>
          <template v-if="showAccountFields">
            <FormField label="accountID">
              <v-text-field v-model="form.accountId" class="gw-field" density="compact" hide-details />
            </FormField>
            <FormField label="deviceID">
              <v-text-field v-model="form.deviceId" class="gw-field" density="compact" hide-details />
            </FormField>
          </template>
        </div>
        <FormField :label="t('master.form.chassis')">
          <v-text-field
            v-model="form.chassis"
            :placeholder="t('master.form.optional')"
            class="gw-field"
            density="compact"
            hide-details
          />
        </FormField>
      </template>

      <div v-if="view.steps.length" class="steps">
        <div class="steps__title">{{ t("master.stepsTitle") }}</div>
        <ol class="steps__list">
          <li v-for="([title, detail], i) in view.steps" :key="i" class="steps__item">
            <span class="steps__num" aria-hidden="true">{{ i + 1 }}</span>
            <span><span class="steps__name">{{ title }}</span> <span class="steps__detail">{{ detail }}</span></span>
          </li>
        </ol>
      </div>

      <div v-if="view.next" class="next-box">
        <v-icon icon="mdi-arrow-right" size="18" class="next-box__icon" aria-hidden="true" />
        <span>
          {{ view.next }}
          <router-link :to="assignRoute" class="next-box__link">{{ t("master.goAssign") }}</router-link>
        </span>
      </div>

      <template #actions>
        <BaseButton class="drawer-btn drawer-btn--cancel" @click="close">{{ t("common.cancel") }}</BaseButton>
        <BaseButton
          :variant="view.danger ? 'danger' : 'primary'"
          class="drawer-btn drawer-btn--ok"
          :disabled="view.okDisabled"
          :loading="saving"
          @click="confirm"
        >
          {{ view.ok }}
        </BaseButton>
      </template>
    </SideDrawer>
  </div>
</template>

<style scoped>
/* List and side panel side by side; the panel wraps below on narrow screens */
.master {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-5);
  align-items: flex-start;
}
.master__list {
  flex: 999 1 560px;
  min-width: 0;
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-card);
  overflow: hidden;
}
.master__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-3);
  align-items: center;
  justify-content: space-between;
  padding: 14px var(--gw-space-4);
  border-bottom: 1px solid var(--gw-border);
}
.master__search {
  flex: 1 1 260px;
}
.master__alerts {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
  padding: var(--gw-space-3) var(--gw-space-4) 0;
}
.cell-sub {
  display: block;
  font-family: var(--gw-font-sans);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.dest-link {
  font-weight: 500;
}
.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--gw-space-1);
}

/* ---- Side panel ---- */
.block {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
}
.step-label {
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
  color: var(--gw-text);
}
.step-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin-right: 6px;
  border-radius: var(--gw-radius-pill);
  background: var(--gw-primary);
  color: var(--gw-on-primary);
  font-size: var(--gw-font-size-2xs);
}
.step-src {
  font-weight: 400;
  color: var(--gw-text-3);
}
.hint {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}

.cat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--gw-space-2);
}
.cat-option {
  min-height: var(--gw-option-min-height);
  padding: var(--gw-space-2) var(--gw-space-3);
  border: 1px solid var(--gw-input-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface);
  color: var(--gw-text);
  font-size: var(--gw-font-size-sm);
  text-align: left;
  cursor: pointer;
}
.cat-option--on {
  border: 2px solid var(--gw-primary);
  background: var(--gw-selected-row);
}
.cat-option:focus-visible,
.option:focus-visible {
  outline: 2px solid var(--gw-primary);
  outline-offset: 2px;
}
.cat-option__id {
  font-weight: 700;
}
.cat-option__name {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}

.option-list {
  max-height: 236px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
}
.option-list__msg {
  padding: var(--gw-space-3);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.option-list__more {
  padding: var(--gw-space-2);
  text-align: center;
}
.option {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  min-height: var(--gw-option-min-height);
  padding: var(--gw-space-2) var(--gw-space-3);
  border-bottom: 1px solid var(--gw-border-row);
  background: var(--gw-surface);
  cursor: pointer;
}
.option--on {
  background: var(--gw-selected-row);
  box-shadow: inset 3px 0 0 var(--gw-primary);
}
.option--off {
  cursor: not-allowed;
  opacity: 0.6;
}
.option__text {
  min-width: 0;
}
.option__serial {
  display: block;
  font-weight: 500;
}
.option__sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}

/* Note with a colored dot (check result, Serial changed) */
.note {
  display: flex;
  gap: var(--gw-space-3);
  align-items: flex-start;
  padding: var(--gw-space-3) 14px;
  border-radius: var(--gw-radius-box);
}
.note__dot {
  flex: none;
  width: 10px;
  height: 10px;
  margin-top: 7px;
  border-radius: var(--gw-radius-pill);
}
.note--primary {
  background: var(--gw-primary-soft);
}
.note--primary .note__dot {
  background: var(--gw-primary);
}
.note--warning {
  background: var(--gw-badge-warning-bg);
}
.note--warning .note__dot {
  background: var(--gw-warning-accent);
}
.note--danger {
  background: var(--gw-danger-soft);
}
.note--danger .note__dot {
  background: var(--gw-danger);
}
.note__title {
  font-weight: 600;
}
.note__text {
  font-size: var(--gw-font-size-sm);
  color: var(--gw-text-2);
}
/* "Update" in the exists note: jumps to editing that box */
.note__action {
  margin-top: var(--gw-space-2);
}

.summary-box {
  padding: var(--gw-space-3) 14px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface-muted);
}
.summary-box__serial {
  font-weight: 500;
}
.summary-box__sub {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.warn-box {
  padding: var(--gw-space-3) 14px;
  border-radius: var(--gw-radius-box);
  background: var(--gw-badge-warning-bg);
  color: var(--gw-badge-warning-fg);
  font-size: var(--gw-font-size-sm);
}
.warn-box__title {
  font-weight: 600;
}
.warn-box__link {
  color: inherit;
  font-weight: 600;
}
.plain-text {
  font-size: var(--gw-font-size-sm);
}

.form-head {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-1);
}
.form-head__title {
  font-weight: 600;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--gw-space-3);
}
/* Serial edited: thick amber border, as in the design */
.field--changed :deep(.v-field__outline) {
  --v-field-border-width: 2px;
  color: var(--gw-warning-accent) !important;
}

.steps {
  padding-top: 14px;
  border-top: 1px solid var(--gw-border);
}
.steps__title {
  margin-bottom: var(--gw-space-2);
  font-weight: 600;
}
.steps__list {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.steps__item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: var(--gw-font-size-sm);
}
.steps__num {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: var(--gw-radius-pill);
  background: var(--gw-primary-soft);
  color: var(--gw-primary);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
}
.steps__name {
  font-weight: 600;
}
.steps__detail {
  color: var(--gw-text-2);
}

.next-box {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: var(--gw-space-3) 14px;
  border: 1px dashed var(--gw-input-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-sm);
}
.next-box__icon {
  flex: none;
  margin-top: 2px;
  color: var(--gw-primary);
}
.next-box__link {
  font-weight: 600;
}

.drawer-btn.gw-btn {
  height: 46px !important;
}
.drawer-btn--cancel {
  flex: 1 1 0;
}
.drawer-btn--ok {
  flex: 2 1 0;
}

@media (max-width: 480px) {
  .form-grid,
  .cat-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
