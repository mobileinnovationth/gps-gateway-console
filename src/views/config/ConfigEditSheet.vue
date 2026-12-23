<script setup lang="ts" generic="R extends Record<string, any>">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { ApiError } from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import {
  checkField,
  initialText,
  parseField,
  readOnlyText,
  type ConfigField,
  type ConfigReset,
} from "./configForm";

/**
 * Edit sheet of the System Configuration pages: read-only values, the editable fields with their
 * notes (hint / orange warn / blue info / error), the reset-to-default button with its confirm box,
 * and "จะเปลี่ยน: …" next to Cancel / Save. Only changed fields are sent; client errors use the
 * API's codes ({prefix}_NOTHING_TO_UPDATE / {prefix}_INVALID_REQUEST).
 */
const props = defineProps<{
  row: R | null;
  title: string;
  subtitle: string;
  fields: ConfigField<R>[];
  /** Error code prefix, e.g. CONFIG_APP */
  prefix: string;
  reset?: ConfigReset | null;
  /** No update permission: every field read-only, no save / reset */
  readonly?: boolean;
  /** Sends the PATCH; resolves to the fields that changed (data.fields) */
  save: (patch: Record<string, unknown>) => Promise<string[]>;
}>();
const emit = defineEmits<{
  saved: [result: { fields: string[]; patch: Record<string, unknown> }];
  reset: [];
}>();
const open = defineModel<boolean>({ default: false });
const { t } = useI18n();

const draft = ref<Record<string, string>>({});
const errs = ref<Record<string, string>>({});
const formErr = ref("");
const confirming = ref(false);
const busy = ref(false);

watch(
  () => props.row,
  () => {
    draft.value = {};
    errs.value = {};
    formErr.value = "";
    confirming.value = false;
  },
);

const initial = (f: ConfigField<R>) => (props.row ? initialText(f, props.row, t) : "");
const val = (f: ConfigField<R>) => (f.key in draft.value ? draft.value[f.key] : initial(f));
const isRo = (f: ConfigField<R>) => f.kind === "ro" || (!!props.readonly && f.kind !== "view");
const editable = computed(() => props.fields.filter((f) => !isRo(f) && f.kind !== "view"));
const changed = computed(() => editable.value.filter((f) => val(f) !== initial(f)).map((f) => f.key));

function input(f: ConfigField<R>, v: string | null) {
  draft.value = { ...draft.value, [f.key]: v ?? "" };
  const { [f.key]: _, ...rest } = errs.value;
  errs.value = rest;
  formErr.value = "";
}

/** select / bool choices; a current value that isn't offered (e.g. ERROR set by the app) shows on top but can't be picked */
function options(f: ConfigField<R>) {
  if (f.kind === "bool") {
    const [off, on] = f.boolLabels ?? ["false", "true"];
    return [
      { title: off, value: "false" },
      { title: on, value: "true" },
    ];
  }
  const list = (f.options ?? []).map((o) => ({ title: o, value: o, props: {} as Record<string, unknown> }));
  const cur = initial(f);
  if (cur && !(f.options ?? []).includes(cur))
    list.unshift({ title: t("cfg.currentOption", { value: cur }), value: cur, props: { disabled: true } });
  return list;
}

const notes = (f: ConfigField<R>) => {
  if (!props.row || isRo(f)) return { warn: "", info: "" };
  const v = val(f);
  return { warn: f.warn?.(props.row, v) ?? "", info: f.info?.(props.row, v) ?? "" };
};

const apiError = (e: unknown) =>
  e instanceof ApiError ? `${e.code ?? e.status} · ${e.message}` : e instanceof Error ? e.message : String(e);

async function save() {
  if (!props.row) return;
  if (!changed.value.length) {
    formErr.value = `${props.prefix}_NOTHING_TO_UPDATE · ${t("cfg.nothing")}`;
    return;
  }
  const found: Record<string, string> = {};
  for (const f of editable.value) {
    if (!changed.value.includes(f.key)) continue;
    const e = checkField(f, val(f), props.row, t);
    if (e) found[f.key] = e;
  }
  const first = Object.values(found)[0];
  if (first) {
    errs.value = found;
    formErr.value = `${props.prefix}_INVALID_REQUEST · ${first}`;
    return;
  }
  const patch: Record<string, unknown> = {};
  for (const f of editable.value) if (changed.value.includes(f.key)) patch[f.key] = parseField(f, val(f));
  busy.value = true;
  try {
    const fields = await props.save(patch);
    emit("saved", { fields: fields.length ? fields : changed.value, patch });
  } catch (e) {
    formErr.value = apiError(e);
  } finally {
    busy.value = false;
  }
}

async function confirmReset() {
  if (!props.reset) return;
  busy.value = true;
  try {
    await props.reset.run();
    emit("reset");
  } catch (e) {
    formErr.value = apiError(e);
    confirming.value = false;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <SideSheet v-model="open" :width="600">
    <template #title>{{ readonly ? title : t("cfg.editTitle", { title }) }}</template>
    <template #subtitle><span class="font-mono">{{ subtitle }}</span></template>

    <template v-if="row">
      <div v-for="f in fields" :key="f.key" class="cfg-field">
        <!-- read-only value -->
        <div v-if="isRo(f) && f.kind !== 'view' && f.kind !== 'json'" class="cfg-field__label">
          {{ f.label }}
          <div class="cfg-ro">{{ readOnlyText(f, row, t) }}</div>
        </div>
        <!-- JSON / multi-line value: dashed box -->
        <div v-else-if="f.kind === 'view' || isRo(f)" class="cfg-field__label">
          {{ f.label }}
          <pre class="cfg-view">{{ initial(f) || "-" }}</pre>
        </div>
        <label v-else-if="f.kind === 'text' || f.kind === 'number'" class="cfg-field__label">
          {{ f.label }}
          <v-text-field
            :model-value="val(f)"
            :type="f.kind === 'number' ? 'number' : 'text'"
            :min="f.kind === 'number' ? f.min : undefined"
            :max="f.kind === 'number' ? f.max : undefined"
            :class="['gw-field', { 'font-mono': f.mono }]"
            density="compact"
            variant="outlined"
            hide-details
            :error="!!errs[f.key]"
            autocomplete="off"
            @update:model-value="input(f, $event)"
          />
        </label>
        <label v-else-if="f.kind === 'select' || f.kind === 'bool'" class="cfg-field__label">
          {{ f.label }}
          <v-select
            :model-value="val(f)"
            :items="options(f)"
            class="gw-field"
            density="compact"
            variant="outlined"
            hide-details
            :error="!!errs[f.key]"
            @update:model-value="input(f, $event)"
          />
        </label>
        <label v-else-if="f.kind === 'json'" class="cfg-field__label">
          {{ f.label }}
          <v-textarea
            :model-value="val(f)"
            :rows="f.rows ?? 8"
            class="cfg-json"
            variant="outlined"
            hide-details
            spellcheck="false"
            :error="!!errs[f.key]"
            @update:model-value="input(f, $event)"
          />
        </label>

        <div v-if="notes(f).info" class="cfg-note cfg-note--info">{{ notes(f).info }}</div>
        <div v-if="notes(f).warn" class="cfg-note cfg-note--warn">{{ notes(f).warn }}</div>
        <div v-if="errs[f.key]" class="cfg-err" role="alert">{{ errs[f.key] }}</div>
        <div v-if="f.hint && !isRo(f)" class="cfg-hint">{{ f.hint }}</div>
      </div>

      <div v-if="confirming && reset" role="alertdialog" :aria-label="t('cfg.confirm')" class="cfg-confirm">
        <div><strong>{{ t("cfg.reset.label") }}</strong> · {{ t("cfg.reset.text", { id: reset.id, url: reset.url }) }}</div>
        <div class="cfg-confirm__actions">
          <BaseButton size="sm" :disabled="busy" @click="confirming = false">{{ t("common.cancel") }}</BaseButton>
          <BaseButton size="sm" variant="warning" :loading="busy" @click="confirmReset">{{ t("cfg.confirm") }}</BaseButton>
        </div>
      </div>

      <NoticeBox v-if="formErr" tone="danger">{{ formErr }}</NoticeBox>

      <footer class="cfg-foot">
        <div class="cfg-foot__left">
          <BaseButton
            v-if="reset && !readonly"
            size="sm"
            variant="outline-warning"
            :disabled="reset.disabled || busy"
            @click="(confirming = true), (formErr = '')"
          >
            {{ t("cfg.reset.label") }}
          </BaseButton>
          <span v-if="!readonly" class="cfg-changed" aria-live="polite">
            {{ changed.length ? t("cfg.changed", { fields: changed.join(", ") }) : t("cfg.nothing") }}
          </span>
        </div>
        <div class="cfg-foot__right">
          <BaseButton @click="open = false">{{ readonly ? t("common.close") : t("common.cancel") }}</BaseButton>
          <BaseButton v-if="!readonly" variant="primary" :loading="busy && !confirming" :disabled="busy" @click="save">
            {{ t("common.save") }}
          </BaseButton>
        </div>
      </footer>
    </template>
  </SideSheet>
</template>

<style scoped>
.cfg-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cfg-field__label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.cfg-ro {
  display: flex;
  align-items: center;
  min-height: var(--gw-icon-button);
  padding: 0 var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  background: var(--gw-bg);
  color: var(--gw-text);
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-sm);
  overflow-wrap: anywhere;
}
.cfg-view {
  margin: 0;
  max-height: 220px;
  overflow-y: auto;
  padding: 10px var(--gw-space-3);
  background: var(--gw-bg);
  border: 1px dashed var(--gw-input-border);
  border-radius: var(--gw-radius-control);
  color: var(--gw-text);
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-2xs);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
.cfg-json :deep(textarea) {
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-xs);
  line-height: 1.6;
}
.cfg-note {
  padding: var(--gw-space-2) 10px;
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-xs);
  overflow-wrap: anywhere;
}
.cfg-note--info {
  color: var(--gw-primary);
  background: var(--gw-primary-soft);
}
.cfg-note--warn {
  color: var(--gw-badge-warning-fg);
  background: var(--gw-badge-warning-bg);
}
.cfg-err {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-danger);
}
.cfg-hint {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.cfg-confirm {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: var(--gw-space-3) 14px;
  border: 1px solid var(--gw-warning-border-strong);
  border-radius: var(--gw-radius-box);
  background: var(--gw-badge-warning-bg);
  color: var(--gw-badge-warning-fg);
  font-size: var(--gw-font-size-sm);
}
.cfg-confirm__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--gw-space-2);
}
.cfg-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
  padding-top: 14px;
  border-top: 1px solid var(--gw-border-row);
}
.cfg-foot__left,
.cfg-foot__right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
}
.cfg-changed {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
</style>
