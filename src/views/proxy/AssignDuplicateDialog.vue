<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { deviceApi, type DestinationInfoResponse, type DevicesResponse, type RegistrationInfo } from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseDialog from "@/components/ui/BaseDialog.vue";
import FormField from "@/components/ui/FormField.vue";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import type { RegisterRequest } from "./AssignRegisterDialog.vue";
import { KIND_TONE, hasFormFields, loadRegisterInfo, registerBase, supports, type Dest } from "./assign";

/** add: confirm in the register dialog · addAuto: no fields to fill, the system builds the data */
type StepKind = "removeApi" | "removeOnly" | "close" | "add" | "addAuto" | "open";
type StepStatus = "wait" | "done" | "fail" | "skip";
interface Step {
  proxy: string;
  kind: StepKind;
  status: StepStatus;
}

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  device: DevicesResponse;
  /** Destinations the current device is sending to */
  dests: Dest[];
  info: DestinationInfoResponse[];
  devices: DevicesResponse[];
  askRegister: (r: RegisterRequest) => Promise<boolean>;
}>();
const emit = defineEmits<{ finished: [serial: string, moved: number] }>();

const { t } = useI18n();
const serial = ref("");
const target = ref<DevicesResponse>();
const lookupError = ref("");
/** Destinations the new device already sends to; null while unknown */
const targetSending = ref<number | null>(null);
/** The old device's registration per destination; missing or null until loaded or when it failed */
const regInfo = ref<Record<string, RegistrationInfo | null>>({});
const picked = ref<Record<string, boolean>>({});
const steps = ref<Step[] | null>(null);
const running = ref(false);
/** A register popup for an ADD step is open */
const asking = ref(false);

watch(open, (o) => {
  if (!o) return;
  serial.value = lookupError.value = "";
  target.value = undefined;
  targetSending.value = null;
  steps.value = null;
  picked.value = Object.fromEntries(props.dests.map((d) => [d.proxyCode, true]));
  // Whether ADD needs the dialog depends on the fields the destination has
  regInfo.value = {};
  for (const d of props.dests.filter((x) => x.kind !== "none")) {
    deviceApi
      .registerInfo(props.device.mId, d.proxyCode)
      .then((r) => (regInfo.value[d.proxyCode] = r))
      .catch(() => (regInfo.value[d.proxyCode] = null));
  }
});

async function lookup() {
  const s = serial.value.trim();
  target.value = undefined;
  targetSending.value = null;
  lookupError.value = "";
  const d = props.devices.find((x) => x.serialNo === s && !x.deleted);
  if (!d) return (lookupError.value = t("assign.notFound", { serial: s }));
  if (d.mId === props.device.mId) return (lookupError.value = t("assign.dup.same"));
  target.value = d;
  try {
    const res = await deviceApi.destinationInfo(d.mId);
    if (target.value === d) targetSending.value = (res.supported ?? []).filter((x) => x.sending).length;
  } catch {
    // The count is only shown for information
  }
}

// Without a new device yet, assume every destination can move
const newSupports = (proxy: string) => {
  const p = props.info.find((x) => x.proxyCode === proxy);
  return !target.value || !p || supports(p, target.value.GPSModelCode);
};

// Until the registration is loaded, assume the dialog is needed
const needsDialog = (proxy: string) => {
  const r = regInfo.value[proxy];
  return !r || hasFormFields(r);
};

function stepsOf(d: Dest): StepKind[] {
  if (d.kind === "none") return ["close", "open"];
  return [d.kind === "api" ? "removeApi" : "removeOnly", needsDialog(d.proxyCode) ? "add" : "addAuto"];
}

const rows = computed(() =>
  props.dests.map((d) => {
    const unsupported = !newSupports(d.proxyCode);
    return { ...d, unsupported, on: !unsupported && !!picked.value[d.proxyCode], steps: stepsOf(d) };
  }),
);
const toMove = computed(() => rows.value.filter((r) => r.on));
const skipped = computed(() => rows.value.filter((r) => r.unsupported).length);
const dialogs = computed(() => toMove.value.filter((r) => r.steps.includes("add")).length);

async function exec(s: Step) {
  const oldId = props.device.mId;
  const newId = target.value!.mId;
  switch (s.kind) {
    case "removeApi":
    case "removeOnly":
      await deviceApi.destinationRegister({ mId: oldId, proxyCode: s.proxy, action: "REMOVE" });
      return true;
    case "close":
    case "open":
      await deviceApi.destinationAssign({
        mId: s.kind === "close" ? oldId : newId,
        proxyCode: s.proxy,
        action: s.kind === "close" ? "CLOSE" : "OPEN",
      });
      return true;
    case "addAuto":
      // Same data as confirming the dialog unchanged: the new device's system data, filled from the old one
      await deviceApi.destinationRegister({
        mId: newId,
        proxyCode: s.proxy,
        action: "ADD",
        form: registerBase(await loadRegisterInfo(newId, s.proxy, oldId)),
      });
      return true;
    case "add": {
      // The popup fills from the old device's last registration at this destination.
      // This dialog steps aside while it is open, then comes back with the progress.
      asking.value = true;
      try {
        return await props.askRegister({
          mId: newId,
          proxyCode: s.proxy,
          action: "ADD",
          fromMId: oldId,
          newSerial: target.value!.serialNo,
        });
      } finally {
        asking.value = false;
      }
    }
  }
}

// One destination at a time; the new device step is skipped when closing the old one failed
async function runSteps(only?: string) {
  running.value = true;
  for (const s of steps.value!) {
    if (s.status !== "wait" || (only && s.proxy !== only)) continue;
    const prev = steps.value!.find((x) => x.proxy === s.proxy);
    if (prev !== s && prev?.status !== "done") {
      s.status = "skip";
      continue;
    }
    try {
      s.status = (await exec(s)) ? "done" : "fail";
    } catch {
      s.status = "fail";
    }
  }
  running.value = false;
}

function start() {
  steps.value = toMove.value.flatMap((r) => r.steps.map((kind) => ({ proxy: r.proxyCode, kind, status: "wait" as const })));
  runSteps();
}

function retry(proxy: string) {
  steps.value!.filter((s) => s.proxy === proxy && s.status !== "done").forEach((s) => (s.status = "wait"));
  runSteps(proxy);
}

const progress = computed(() =>
  [...new Set(steps.value?.map((s) => s.proxy))].map((proxy) => {
    const ss = steps.value!.filter((s) => s.proxy === proxy);
    const done = ss.every((s) => s.status === "done");
    const failed = ss.some((s) => s.status === "fail" || s.status === "skip");
    const badge = done ? "done" : failed ? "fail" : ss.some((s) => s.status === "done") ? "running" : "wait";
    return { proxy, steps: ss, done, failed, oldClosed: ss[0].status === "done", badge };
  }),
);
const doneCount = computed(() => progress.value.filter((p) => p.done).length);
const failCount = computed(() => progress.value.filter((p) => p.failed).length);
const finished = computed(() => !running.value && !!steps.value?.every((s) => s.status !== "wait"));

const BADGE_TONE: Record<string, BadgeTone> = { done: "success", fail: "danger", running: "neutral", wait: "neutral" };
const MARK: Record<StepStatus, string> = { done: "✓ ", fail: "✕ ", skip: "– ", wait: "" };


function finish() {
  emit("finished", target.value!.serialNo, doneCount.value);
  open.value = false;
}
</script>

<template>
  <!-- Steps aside while a register popup for an ADD step is open, then comes back with the progress -->
  <BaseDialog
    :open="open && !asking"
    :title="t('assign.dup.title')"
    :subtitle="t('assign.dup.sub', { serial: device.serialNo, mId: device.mId })"
    :close-disabled="running"
    @close="open = false"
  >
    <!-- Select the new device and destinations -->
    <template v-if="!steps">
      <div class="lookup">
        <FormField :label="t('assign.dup.newSerial')" class="lookup__field">
          <v-text-field
            v-model="serial"
            class="gw-field font-mono"
            density="compact"
            :error-messages="lookupError"
            hide-details="auto"
            @keyup.enter="lookup"
          />
        </FormField>
        <BaseButton variant="outline-primary" class="lookup__btn" :disabled="!serial.trim()" @click="lookup">
          {{ t("master.check") }}
        </BaseButton>
      </div>
      <div v-if="target" class="found" role="status">
        {{ t("assign.dup.found", { mId: target.mId, model: target.GPSModelName }) }}
        <template v-if="targetSending !== null">
          · {{ targetSending ? t("assign.dup.hasDests", { n: targetSending }) : t("assign.dup.noDests") }}
        </template>
      </div>

      <div class="sub-title">{{ t("assign.dup.steps") }}</div>
      <div class="items">
        <div v-for="r in rows" :key="r.proxyCode" :class="['item', { 'item--warn': r.unsupported }]">
          <v-checkbox
            :disabled="r.unsupported"
            :model-value="r.on"
            color="primary"
            density="compact"
            hide-details
            class="item__check"
            @update:model-value="(v) => (picked[r.proxyCode] = !!v)"
          >
            <template #label>
              <span class="item__label">
                <span class="item__name">{{ r.proxyCode }}</span>
                <StatusBadge :tone="KIND_TONE[r.kind]" shape="tag">{{ t(`assign.kind.${r.kind}`) }}</StatusBadge>
              </span>
            </template>
          </v-checkbox>
          <div v-if="r.unsupported" class="item__warn">{{ t("assign.dup.unsupported") }}</div>
          <ol v-if="r.on" class="item__steps item__steps--plan">
            <li v-for="k in r.steps" :key="k" :class="{ 'step--popup': k === 'add' }">
              {{ t(`assign.dup.step.${k}`, { proxy: r.proxyCode }) }}
            </li>
          </ol>
        </div>
      </div>
      <div class="info-box">
        {{ t("assign.dup.summary", { n: toMove.length, p: dialogs }) }}
        <template v-if="skipped">{{ t("assign.dup.skipped", { n: skipped }) }}</template>
        {{ t("assign.dup.summaryTail") }}
      </div>
    </template>

    <!-- Progress -->
    <template v-else>
      <div class="progress-head">
        <span class="progress-head__title">{{ t("assign.dup.progress") }}</span>
        <span class="progress-head__text">
          {{ t("assign.dup.progressText", { done: doneCount, total: progress.length }) }}
          <template v-if="failCount">{{ t("assign.dup.failedCount", { n: failCount }) }}</template>
        </span>
      </div>
      <div v-for="p in progress" :key="p.proxy" :class="['item', { 'item--error': p.failed && !running }]">
        <div class="item__row">
          <span class="item__name">{{ p.proxy }}</span>
          <StatusBadge :tone="BADGE_TONE[p.badge]">{{ t(`assign.dup.badge.${p.badge}`) }}</StatusBadge>
        </div>
        <ol class="item__steps">
          <li v-for="s in p.steps" :key="s.kind" :class="`step--${s.status}`">
            {{ MARK[s.status] }}{{ t(`assign.dup.step.${s.kind}`, { proxy: p.proxy }) }}
          </li>
        </ol>
        <div v-if="p.failed && !running" class="item__fail">
          <span>{{ p.oldClosed ? t("assign.dup.failClosed", { proxy: p.proxy }) : t("assign.dup.failOpen") }}</span>
          <BaseButton variant="outline-danger" size="xs" @click="retry(p.proxy)">{{ t("assign.dup.retry") }}</BaseButton>
        </div>
      </div>
      <div v-if="finished" :class="['done-box', failCount ? 'done-box--fail' : 'done-box--ok']" role="status">
        {{ failCount ? t("assign.dup.doneFail") : t("assign.dup.doneOk") }}
      </div>
    </template>

    <template #actions>
      <template v-if="!steps">
        <BaseButton @click="open = false">{{ t("common.cancel") }}</BaseButton>
        <BaseButton variant="primary" class="gw-dialog-btn--wide" :disabled="!target || !toMove.length" @click="start">
          {{ t("assign.dup.start") }}
        </BaseButton>
      </template>
      <BaseButton v-else variant="primary" :disabled="!finished" @click="finish">{{ t("common.close") }}</BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.lookup {
  display: flex;
  gap: var(--gw-space-2);
  align-items: flex-start;
}
.lookup__field {
  flex: 1 1 auto;
}
/* Level with the input under its label */
.lookup__btn {
  margin-top: 25px;
}
.found {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-badge-success-fg);
}
.sub-title {
  font-size: var(--gw-font-size-sm);
  font-weight: 600;
}
.items {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.item {
  padding: var(--gw-space-2) var(--gw-space-3);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface);
}
.item--warn {
  border-color: var(--gw-warning-border);
  background: var(--gw-warning-surface);
}
.item--error {
  border-color: var(--gw-danger-border-soft);
}
.item__check :deep(.v-label) {
  flex: 1 1 auto;
  opacity: 1;
}
.item__label {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: space-between;
  gap: var(--gw-space-2);
  color: var(--gw-text);
}
.item__name {
  font-weight: 600;
}
.item__warn {
  padding-left: 30px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-badge-warning-fg);
}
.item__row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
}
.item__steps {
  margin: var(--gw-space-1) 0 0;
  padding-left: 20px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.item__steps--plan {
  margin-bottom: 2px;
  padding-left: 50px;
}
.step--popup {
  font-weight: 600;
  color: var(--gw-primary);
}
.step--done {
  color: var(--gw-badge-success-fg);
}
.step--fail {
  color: var(--gw-danger);
}
.step--skip {
  color: var(--gw-text-3);
}
.item__fail {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
  margin-top: 6px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-danger);
}
.info-box {
  padding: 10px var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.progress-head {
  display: flex;
  justify-content: space-between;
  font-size: var(--gw-font-size-sm);
}
.progress-head__title {
  font-weight: 600;
}
.progress-head__text {
  color: var(--gw-text-2);
}
.done-box {
  padding: 10px var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-sm);
}
.done-box--ok {
  background: var(--gw-badge-success-bg);
  color: var(--gw-badge-success-fg);
}
.done-box--fail {
  background: var(--gw-danger-soft);
  color: var(--gw-danger);
}
</style>
