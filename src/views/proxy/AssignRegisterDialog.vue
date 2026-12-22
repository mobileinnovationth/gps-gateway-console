<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { deviceApi, type RegisterAction, type RegistrationInfo } from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseDialog from "@/components/ui/BaseDialog.vue";
import FormField from "@/components/ui/FormField.vue";
import { formatDateTime } from "@/utils/format";
import { isFormField, isPrimitive, loadRegisterInfo, registerBase } from "./assign";

export interface RegisterRequest {
  mId: number;
  proxyCode: string;
  action: RegisterAction;
  /** Duplicate: fill the form from this device's registration and show the new serial */
  fromMId?: number;
  newSerial?: string;
}

/** Popup data built from GET /device/destination/register/info */
interface FormData {
  /** Registration details, read-only */
  auto: { label: string; value: string }[];
  /** Editable fields: from the last payload, else the destination's defaults */
  form: { key: string; value: string; required: boolean }[];
  /** Defaults + last payload + system data; edited values are written over it when sending */
  base: Record<string, unknown>;
}

const props = defineProps<{ request: RegisterRequest | null }>();
const emit = defineEmits<{ done: []; cancel: [] }>();

const { t } = useI18n();
const data = ref<FormData>();
const values = ref<Record<string, string>>({});

const showValue = (v: unknown) =>
  v == null || v === "" ? "-" : String(isPrimitive(v) ? formatDateTime(v) : JSON.stringify(v));

/**
 * Fields the user fills are the destination's config fields (`defaults`), filled from the last
 * payload when it has them. Everything else in the payload came from the system: shown, not edited.
 * REMOVE edits nothing and shows the whole registration.
 */
function toFormData(info: RegistrationInfo, action: RegisterAction): FormData {
  const base = registerBase(info);
  const editable = (k: string) => action !== "REMOVE" && isFormField(info, k);
  const required = new Set(info.required ?? []);
  const form = Object.keys(base)
    .filter(editable)
    .map((key) => ({ key, value: base[key] == null ? "" : String(base[key]), required: required.has(key) }));
  // REMOVE shows the registered data that identifies the device (not the fields the user filled);
  // otherwise the system's data first, then the rest
  const shown =
    action === "REMOVE"
      ? Object.entries(info.payload ?? {}).filter(([k]) => !(k in (info.defaults ?? {})))
      : [...Object.entries(info.system ?? {}), ...Object.entries(base).filter(([k]) => !(k in (info.system ?? {})))].filter(
          ([k]) => !editable(k),
        );
  let auto = shown.map(([label, v]) => ({ label, value: showValue(v) }));
  // Nothing registered yet: show what the system knows about the registration instead
  if (!auto.length) {
    auto = [
      { label: "mId", value: String(info.mId) },
      { label: "registered", value: String(!!info.registered) },
      { label: "regRef", value: showValue(info.regRef) },
      { label: "lastAction", value: showValue(info.lastAction) },
    ];
  }
  return { auto, form, base };
}

// Edited text goes back with the type the field had (number / boolean / string)
function toPayload(d: FormData) {
  const out: Record<string, unknown> = { ...d.base };
  for (const { key } of d.form) {
    const v = values.value[key] ?? "";
    const orig = d.base[key];
    out[key] =
      typeof orig === "number" && v.trim() !== "" && !isNaN(Number(v))
        ? Number(v)
        : typeof orig === "boolean"
          ? v.trim().toLowerCase() === "true"
          : v;
  }
  return out;
}
const loading = ref(false);
const saving = ref(false);
const loadError = ref("");
const saveError = ref("");

watch(
  () => props.request,
  async (r) => {
    data.value = undefined;
    loadError.value = saveError.value = "";
    if (!r) return;
    loading.value = true;
    try {
      const d = toFormData(await loadRegisterInfo(r.mId, r.proxyCode, r.fromMId), r.action);
      data.value = d;
      values.value = Object.fromEntries(d.form.map((f) => [f.key, f.value]));
    } catch (e) {
      loadError.value = e instanceof Error ? e.message : String(e);
    } finally {
      loading.value = false;
    }
  },
);

const action = computed(() => props.request?.action ?? "ADD");
const valid = computed(
  () => !!data.value && data.value.form.every((f) => !f.required || !!values.value[f.key]?.trim()),
);

async function confirm() {
  const r = props.request;
  if (!r) return;
  saving.value = true;
  saveError.value = "";
  try {
    await deviceApi.destinationRegister({
      mId: r.mId,
      proxyCode: r.proxyCode,
      action: r.action,
      ...(r.action !== "REMOVE" && data.value && { form: toPayload(data.value) }),
    });
    emit("done");
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <BaseDialog
    :open="!!request"
    :title="request ? `${request.action} · ${request.proxyCode}` : ''"
    :subtitle="t(`assign.dialog.sub.${action}`)"
    @close="emit('cancel')"
  >
    <template v-if="request?.newSerial" #note>
      <p class="dup-note">{{ t("assign.dialog.dupNote", { serial: request.newSerial }) }}</p>
    </template>

    <v-progress-linear v-if="loading" indeterminate color="primary" :aria-label="t('common.loading')" />
    <v-alert v-if="loadError" type="error" density="compact">{{ loadError }}</v-alert>

    <template v-if="data">
      <div class="sub-title">
        {{ action === "REMOVE" ? t("assign.dialog.autoTitleRemove") : t("assign.dialog.autoTitle") }}
      </div>
      <dl class="auto-grid">
        <div v-for="a in data.auto" :key="a.label" class="auto-grid__item">
          <dt>{{ a.label }}</dt>
          <dd class="font-mono">{{ a.value }}</dd>
        </div>
      </dl>

      <template v-if="data.form.length">
        <div class="sub-title">
          {{ t("assign.dialog.formTitle") }}
          <span class="sub-title__hint">· {{ t("assign.dialog.formHint") }}</span>
        </div>
        <div class="form-grid">
          <FormField v-for="f in data.form" :key="f.key" :label="f.key" :required="f.required">
            <v-text-field v-model="values[f.key]" class="gw-field" density="compact" hide-details />
          </FormField>
        </div>
      </template>
      <div v-else class="info-box">
        {{ action === "REMOVE" ? t("assign.dialog.noFormRemove") : t("assign.dialog.noForm") }}
      </div>
    </template>

    <div v-if="saveError && request" class="error-box" role="alert">
      <div class="error-box__code">REGISTER_{{ request.proxyCode }}_API_FAILED</div>
      <div>{{ t("assign.dialog.failed") }}</div>
      <div class="error-box__detail">{{ saveError }}</div>
    </div>

    <template #actions>
      <BaseButton @click="emit('cancel')">{{ t("common.cancel") }}</BaseButton>
      <BaseButton
        :variant="action === 'REMOVE' ? 'danger' : 'primary'"
        class="gw-dialog-btn--wide"
        :disabled="!valid"
        :loading="saving"
        @click="confirm"
      >
        {{ t(`assign.dialog.ok.${action}`) }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.dup-note {
  margin: 6px 0 0;
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  color: var(--gw-primary);
}
.sub-title {
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
  color: var(--gw-text-2);
}
.sub-title__hint {
  font-weight: 400;
  color: var(--gw-text-3);
}
.auto-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px var(--gw-space-3);
  margin: 0;
  padding: 10px var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-xs);
}
.auto-grid__item {
  min-width: 0;
}
.auto-grid dt {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.auto-grid dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--gw-space-3);
}
.info-box {
  padding: 10px var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.error-box {
  padding: 10px var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  background: var(--gw-danger-soft);
  color: var(--gw-danger);
  font-size: var(--gw-font-size-sm);
}
.error-box__code {
  font-weight: 600;
}
.error-box__detail {
  font-size: var(--gw-font-size-2xs);
}
@media (max-width: 480px) {
  .auto-grid,
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
