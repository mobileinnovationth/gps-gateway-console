<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  deviceApi,
  destinationApi,
  type DestinationInfoResponse,
  type DestinationSelect,
  type DeviceMasterResponse,
  type ProxyDestination,
  type DevicesResponse,
} from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import FormField from "@/components/ui/FormField.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import AssignRegisterDialog, { type RegisterRequest } from "./AssignRegisterDialog.vue";
import AssignDuplicateDialog from "./AssignDuplicateDialog.vue";
import { KIND_TONE, kindOf, supports, type Dest, type Kind } from "./assign";

const { t } = useI18n();
const route = useRoute();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

const master = ref<DeviceMasterResponse>();
const info = ref<DestinationInfoResponse[]>([]);
const lines = ref<DestinationSelect[]>([]);

async function load() {
  const [m, i, l] = await Promise.all([
    run(deviceApi.master),
    destinationApi.info().catch(() => []),
    destinationApi.list().catch(() => []),
  ]);
  master.value = m;
  info.value = i;
  lines.value = l;
  if (typeof route.query.serial === "string") {
    serialInput.value = route.query.serial;
    search();
  }
}

onMounted(load);

// ---- 1. Device ----

const serialInput = ref<string | null>(null);
const device = ref<DevicesResponse>();
// Closed devices can't be assigned, so they are not offered
const serialOptions = computed(() => (master.value?.devices ?? []).filter((d) => !d.deleted));

// Match serial or plate number
function filterDevice(_value: string, query: string, item?: { raw: DevicesResponse }) {
  const q = query.trim().toUpperCase();
  return !!item && (item.raw.serialNo.toUpperCase().includes(q) || item.raw.plateNo?.toUpperCase().includes(q));
}
const searchError = ref("");
const vehicle = reactive({ plateNo: "", provinceCode: null as number | null, chassis: "" });
const savingVehicle = ref(false);
const vehicleSaved = ref(false);
const vehicleError = ref("");

async function search() {
  const s = serialInput.value?.trim() ?? "";
  device.value = undefined;
  status.value = {};
  statusError.value = message.value = searchError.value = "";
  vehicleSaved.value = false;
  if (!s) return;
  const d = master.value?.devices.find((x) => x.serialNo === s);
  if (!d) return (searchError.value = t("assign.notFound", { serial: s }));
  if (d.deleted) return (searchError.value = t("assign.deleted"));
  searchError.value = "";
  device.value = d;
  Object.assign(vehicle, { plateNo: d.plateNo, provinceCode: d.provinceCode, chassis: d.chassis });
  await loadStatus();
}

async function saveVehicle() {
  const d = device.value!;
  savingVehicle.value = true;
  vehicleError.value = "";
  try {
    await deviceApi.masterUpsert({
      mId: d.mId,
      serialNo: d.serialNo,
      categoryId: d.categoryId,
      GPSModelCode: d.GPSModelCode,
      accountId: d.accountId,
      deviceId: d.deviceId,
      imeiNo: d.imeiNo,
      ...vehicle,
    });
    // Keep the device list in step with what was saved
    Object.assign(d, vehicle);
    vehicleSaved.value = true;
  } catch (e) {
    vehicleError.value = e instanceof Error ? e.message : String(e);
  } finally {
    savingVehicle.value = false;
  }
}

// ---- 2. Destinations ----

// The device's state on each proxy, from /device/destination/info/:mId
type Status = Pick<ProxyDestination, "proxyCode" | "sending" | "registered"> & Partial<ProxyDestination>;
const status = ref<Record<string, Status>>({});
const statusError = ref("");
const busy = ref<string | null>(null);
const message = ref("");

async function loadStatus() {
  statusError.value = "";
  try {
    const res = await deviceApi.destinationInfo(device.value!.mId);
    status.value = Object.fromEntries((res.supported ?? []).map((s) => [s.proxyCode, s]));
  } catch (e) {
    statusError.value = e instanceof Error ? e.message : String(e);
  }
}

const dests = computed<Dest[]>(() =>
  info.value.map((p) => ({
    proxyCode: p.proxyCode,
    kind: kindOf(p),
    lines: lines.value.filter((l) => l.proxyCode === p.proxyCode).map((l) => l.tmType || l.name),
    // Prefer the API's answer; fall back to ProxyDeviceType from /destination/info
    models: status.value[p.proxyCode]?.supportedModels ?? (p.models ?? []).map((m) => m.name),
    supported:
      status.value[p.proxyCode]?.supported ?? (!!device.value && supports(p, device.value.GPSModelCode)),
    active: !!status.value[p.proxyCode]?.sending,
    registered: !!status.value[p.proxyCode]?.registered,
  })),
);

// Supported or sending first; proxies that can't take this model go last
const rows = computed(() => {
  const usable = (d: Dest) => d.supported || d.active;
  const list = [...dests.value.filter(usable), ...dests.value.filter((d) => !usable(d))];
  const firstUnusable = list.findIndex((d) => !usable(d));
  return list.map((d, i) => ({ ...d, groupHead: i === firstUnusable }));
});
const active = computed(() => dests.value.filter((d) => d.active));

type Patch = { active?: boolean; registered?: boolean };

// Show the change at once, then reload the real state from the API
function setStatus(proxyCode: string, patch: Patch) {
  const cur: Status = status.value[proxyCode] ?? { proxyCode, sending: false, registered: false };
  status.value = {
    ...status.value,
    [proxyCode]: { ...cur, sending: patch.active ?? cur.sending, registered: patch.registered ?? cur.registered },
  };
  loadStatus();
}

async function act(proxyCode: string, fn: () => Promise<unknown>, patch: Patch, msg: string) {
  busy.value = proxyCode;
  message.value = "";
  try {
    await fn();
    setStatus(proxyCode, patch);
    message.value = msg;
  } catch (e) {
    statusError.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = null;
  }
}

async function toggle(d: Dest) {
  const mId = device.value!.mId;
  const p = d.proxyCode;
  if (!d.active) {
    if (!d.supported) return;
    if (d.kind === "none") {
      return act(p, () => deviceApi.destinationAssign({ mId, proxyCode: p, action: "OPEN" }), { active: true }, t("assign.msg.open", { proxy: p }));
    }
    const action = status.value[p]?.nextAction || (d.registered ? "UPDATE" : "ADD");
    if (await askRegister({ mId, proxyCode: p, action })) {
      setStatus(p, { active: true, registered: true });
      message.value = t("assign.msg.registered", { action, proxy: p });
    }
    return;
  }
  if (d.kind === "api") {
    if (await askRegister({ mId, proxyCode: p, action: "REMOVE" })) {
      setStatus(p, { active: false, registered: false });
      message.value = t("assign.msg.remove", { proxy: p });
    }
  } else if (d.kind === "reg") {
    await act(
      p,
      () => deviceApi.destinationRegister({ mId, proxyCode: p, action: "REMOVE" }),
      { active: false, registered: true },
      t("assign.msg.removeOnly", { proxy: p }),
    );
  } else {
    await act(p, () => deviceApi.destinationAssign({ mId, proxyCode: p, action: "CLOSE" }), { active: false }, t("assign.msg.close", { proxy: p }));
  }
}

async function openUpdate(d: Dest) {
  message.value = "";
  if (await askRegister({ mId: device.value!.mId, proxyCode: d.proxyCode, action: "UPDATE" })) {
    message.value = t("assign.msg.registered", { action: "UPDATE", proxy: d.proxyCode });
  }
}

// ---- Register dialog, awaited by toggles and Duplicate ----

const registerReq = ref<RegisterRequest | null>(null);
let resolveRegister: ((ok: boolean) => void) | null = null;

function askRegister(r: RegisterRequest) {
  registerReq.value = r;
  return new Promise<boolean>((resolve) => (resolveRegister = resolve));
}
function closeRegister(ok: boolean) {
  registerReq.value = null;
  resolveRegister?.(ok);
  resolveRegister = null;
}

// ---- Duplicate ----

const dupOpen = ref(false);

async function onDuplicated(serial: string, moved: number) {
  message.value = t("assign.dup.finished", { serial, n: moved });
  await loadStatus();
}

const modelName = computed(() => device.value?.GPSModelName ?? "");

function linesText(d: Dest) {
  const text = t("assign.lines", { n: d.lines.length, names: d.lines.join(", ") });
  return !d.active && d.registered ? `${text} · ${t("assign.registeredBefore")}` : text;
}

function supportNote(d: Dest) {
  const models = d.models.join(", ") || t("assign.noSupportedModels");
  const prefix = d.active ? t("assign.noLongerSupported", { model: modelName.value }) : "";
  return prefix + t("assign.supportedModels", { models });
}

const KINDS: Kind[] = ["api", "reg", "none"];
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("assign.subtitle") }}</template>
  </PageHeader>

  <div class="assign">
    <v-alert v-if="error" type="error" density="compact">{{ error }}</v-alert>

    <!-- 1. Device -->
    <section class="card" aria-labelledby="assign-box">
      <div class="card__head">
        <h2 id="assign-box" class="card__title">{{ t("assign.box") }}</h2>
        <BaseButton size="sm" icon="mdi-content-copy" :disabled="!active.length" @click="dupOpen = true">
          {{ t("assign.dup.title") }}
        </BaseButton>
      </div>

      <div class="search-row">
        <FormField :label="t('col.serial')" class="search-row__field">
          <v-autocomplete
            v-model="serialInput"
            :items="serialOptions"
            item-title="serialNo"
            item-value="serialNo"
            :custom-filter="filterDevice"
            class="gw-field font-mono"
            density="compact"
            :error-messages="searchError"
            hide-details="auto"
            :loading="loading"
            clearable
            auto-select-first
            @update:model-value="search"
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item v-bind="itemProps" :subtitle="`${item.raw.plateNo} · ${item.raw.GPSModelName}`" />
            </template>
          </v-autocomplete>
        </FormField>
        <BaseButton variant="outline-primary" class="search-row__btn" @click="search">{{ t("common.search") }}</BaseButton>
      </div>

      <template v-if="device">
        <dl class="info-grid">
          <div><dt>mId</dt><dd>{{ device.mId }}</dd></div>
          <div><dt>{{ t("col.category") }}</dt><dd>{{ device.categoryId }}</dd></div>
          <div><dt>{{ t("col.gpsModel") }}</dt><dd>{{ device.GPSModelName }}</dd></div>
          <div><dt>{{ t("assign.sending") }}</dt><dd>{{ t("master.destCount", { n: active.length }) }}</dd></div>
        </dl>

        <div class="vehicle-grid">
          <FormField :label="t('master.form.plateNo')">
            <v-text-field v-model="vehicle.plateNo" class="gw-field" density="compact" hide-details />
          </FormField>
          <FormField :label="t('master.form.province')">
            <v-autocomplete
              v-model="vehicle.provinceCode"
              :items="master?.provinces ?? []"
              item-title="provinceName"
              item-value="provinceId"
              class="gw-field"
              density="compact"
              hide-details
            />
          </FormField>
          <FormField :label="t('master.form.chassis')">
            <v-text-field v-model="vehicle.chassis" class="gw-field" density="compact" hide-details />
          </FormField>
        </div>
        <div class="save-row">
          <span class="hint">{{ t("assign.vehicleNote") }}</span>
          <BaseButton variant="primary" size="sm" :loading="savingVehicle" @click="saveVehicle">
            {{ t("assign.saveVehicle") }}
          </BaseButton>
        </div>
        <div v-if="vehicleSaved" class="msg msg--ok" role="status">{{ t("assign.vehicleSaved") }}</div>
        <div v-if="vehicleError" class="msg msg--error" role="alert">{{ vehicleError }}</div>
      </template>
    </section>

    <!-- 2. Destinations -->
    <section v-if="device" class="card" aria-labelledby="assign-dest">
      <div class="card__head card__head--baseline">
        <h2 id="assign-dest" class="card__title">{{ t("assign.dest") }}</h2>
        <i18n-t keypath="assign.activeOf" scope="global" tag="span" class="count">
          <template #active><strong>{{ active.length }}</strong></template>
          <template #total>{{ dests.length }}</template>
        </i18n-t>
      </div>
      <p class="dest-hint">{{ t("assign.destHint") }}</p>
      <div class="legend">
        <span v-for="k in KINDS" :key="k">
          <StatusBadge :tone="KIND_TONE[k]" shape="tag">{{ t(`assign.kind.${k}`) }}</StatusBadge>
          {{ t(`assign.kindHint.${k}`) }}
        </span>
      </div>

      <v-alert v-if="statusError" type="warning" density="compact" class="mb-3">
        {{ t("assign.statusError", { error: statusError }) }}
      </v-alert>

      <div class="dest-list">
        <template v-for="d in rows" :key="d.proxyCode">
          <div v-if="d.groupHead" class="group-head">{{ t("assign.unsupportedHead", { model: modelName }) }}</div>
          <div :class="['dest-row', { 'dest-row--on': d.active, 'dest-row--off': !d.supported && !d.active }]">
            <v-checkbox
              :model-value="d.active"
              :disabled="(!d.supported && !d.active) || busy === d.proxyCode"
              color="primary"
              hide-details
              density="compact"
              class="dest-row__check"
              @update:model-value="toggle(d)"
            >
              <template #label>
                <span class="dest-row__text">
                  <span class="dest-row__name-line">
                    <span class="dest-row__name">{{ d.proxyCode }}</span>
                    <StatusBadge :tone="KIND_TONE[d.kind]" shape="tag">{{ t(`assign.kind.${d.kind}`) }}</StatusBadge>
                  </span>
                  <span class="dest-row__lines">{{ linesText(d) }}</span>
                  <span v-if="!d.supported" class="dest-row__warn">{{ supportNote(d) }}</span>
                </span>
              </template>
            </v-checkbox>
            <span class="dest-row__side">
              <v-progress-circular
                v-if="busy === d.proxyCode"
                indeterminate
                size="20"
                width="2"
                :aria-label="t('common.loading')"
              />
              <BaseButton
                v-if="d.active && d.kind !== 'none' && d.supported"
                variant="outline-primary"
                size="xs"
                @click="openUpdate(d)"
              >
                {{ t("assign.updateAtDest") }}
              </BaseButton>
              <StatusBadge v-if="d.active" tone="success">{{ t("assign.sending") }}</StatusBadge>
            </span>
          </div>
        </template>
      </div>

      <div v-if="message" class="msg msg--ok mt-3" role="status">{{ message }}</div>
    </section>
  </div>

  <AssignRegisterDialog :request="registerReq" @done="closeRegister(true)" @cancel="closeRegister(false)" />
  <AssignDuplicateDialog
    v-if="device"
    v-model="dupOpen"
    :device="device"
    :dests="active"
    :info="info"
    :devices="master?.devices ?? []"
    :ask-register="askRegister"
    @finished="onDuplicated"
  />
</template>

<style scoped>
.assign {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px var(--gw-space-5);
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-card);
}
.card__head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
}
.card__head--baseline {
  align-items: baseline;
}
.card__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.hint {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}

.search-row {
  display: flex;
  gap: var(--gw-space-2);
  align-items: flex-start;
}
.search-row__field {
  flex: 1 1 auto;
}
/* Level with the input under its label */
.search-row__btn {
  margin-top: 25px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: var(--gw-space-3);
  margin: 0;
  padding: var(--gw-space-3) 14px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-sm);
}
.info-grid dt {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.info-grid dd {
  margin: 0;
}
.vehicle-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--gw-space-3);
}
.save-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

/* Result messages: green (done) / red (failed) */
.msg {
  padding: var(--gw-space-2) var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-sm);
}
.msg--ok {
  background: var(--gw-badge-success-bg);
  color: var(--gw-badge-success-fg);
}
.msg--error {
  background: var(--gw-danger-soft);
  color: var(--gw-danger);
}

.count {
  font-size: var(--gw-font-size-sm);
  color: var(--gw-text-2);
}
.count strong {
  color: var(--gw-text);
}
.dest-hint {
  margin: -12px 0 -6px;
  font-size: var(--gw-font-size-sm);
  color: var(--gw-text-3);
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}

.dest-list {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
}
.group-head {
  margin-top: 10px;
  padding-top: var(--gw-space-3);
  border-top: 1px dashed var(--gw-input-border);
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
  color: var(--gw-text-3);
}
.dest-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--gw-space-2) var(--gw-space-3);
  padding: 6px 14px 6px 6px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface);
}
.dest-row--on {
  border-color: var(--gw-primary-border);
  background: var(--gw-selected-row);
}
.dest-row--off {
  background: var(--gw-surface-muted);
}
.dest-row__check {
  flex: 1 1 auto;
  min-width: 0;
}
.dest-row__check :deep(.v-label) {
  opacity: 1;
  min-height: var(--gw-control-height);
}
.dest-row__text {
  display: block;
  min-width: 0;
  margin-left: var(--gw-space-1);
  color: var(--gw-text);
}
.dest-row__name-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.dest-row__name {
  font-weight: 600;
}
.dest-row--off .dest-row__name {
  color: var(--gw-text-3);
}
.dest-row__lines,
.dest-row__warn {
  display: block;
  margin-top: 2px;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.dest-row__warn {
  color: var(--gw-badge-warning-fg);
}
.dest-row__side {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--gw-space-2);
}
</style>
