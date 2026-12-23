<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { ApiError, userApi, type RoleOption, type UserListItem } from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import FormField from "@/components/ui/FormField.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { usePageHeading } from "@/composables/usePageHeading";
import { generatePassword, PASSWORD_MIN, passwordChecks } from "@/utils/password";

const { t } = useI18n();
const heading = usePageHeading();

type Field = "username" | "fullName" | "email" | "role";

const EMPTY = { username: "", fullName: "", email: "" };
const form = reactive({ ...EMPTY });
const password = ref("");
const showPw = ref(false);
const role = ref<string>("");
const tried = ref(false);
const saving = ref(false);
const errs = ref<Partial<Record<Field, string>>>({});
const apiErr = ref<{ code: string; message: string } | null>(null);
const created = ref<UserListItem | null>(null);

// ---- Roles: GET /roles (only roles below the caller), lowest level first ----
const roles = ref<RoleOption[]>([]);
const rolesLoading = ref(false);
const rolesError = ref("");

async function loadRoles() {
  rolesLoading.value = true;
  rolesError.value = "";
  try {
    roles.value = [...((await userApi.roles()) ?? [])].sort(
      (a, b) => (a.role_level ?? 0) - (b.role_level ?? 0),
    );
  } catch (e) {
    roles.value = [];
    rolesError.value = e instanceof Error ? e.message : String(e);
  } finally {
    rolesLoading.value = false;
  }
  // keep the pick if still offered, else default to the first role
  if (!roles.value.some((r) => r.code === role.value)) role.value = roles.value[0]?.code ?? "";
}
onMounted(loadRoles);

// ---- Validation (same limits as POST /users/register) ----
const fields = computed(() => [
  { key: "username" as const, label: t("register.username"), required: true, type: "text", max: 100, hint: t("register.usernameHint"), mono: true },
  { key: "fullName" as const, label: t("register.fullName"), required: true, type: "text", max: 255, hint: t("register.fullNameHint") },
  { key: "email" as const, label: t("register.email"), required: false, type: "email", max: 255, hint: t("register.emailHint") },
]);

function check() {
  const e: Partial<Record<Field, string>> = {};
  const u = form.username.trim();
  const n = form.fullName.trim();
  const m = form.email.trim();
  if (!u) e.username = t("common.required");
  else if (/\s/.test(u)) e.username = t("register.err.usernameSpaces");
  else if (u.length > 100) e.username = t("register.err.maxLength", { n: 100 });
  if (!n) e.fullName = t("common.required");
  else if (n.length > 255) e.fullName = t("register.err.maxLength", { n: 255 });
  if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) e.email = t("register.err.emailInvalid");
  else if (m.length > 255) e.email = t("register.err.maxLength", { n: 255 });
  if (!role.value) e.role = t("common.required");
  return e;
}

/** Show a field's error once the user leaves it. */
function touch(k: Field) {
  const e = check()[k];
  errs.value = { ...errs.value, [k]: e };
}
const pwTouched = ref(false);
const pwError = computed(() =>
  !(tried.value || pwTouched.value) ? "" : !password.value ? t("common.required") : "",
);

const rules = computed(() =>
  passwordChecks(password.value).map((c) => ({
    ok: c.ok,
    text: t(`register.rule.${c.key}`, { n: PASSWORD_MIN }),
  })),
);
const pwOk = computed(() => rules.value.every((r) => r.ok));
const pwPolicyBad = computed(() => tried.value && !!password.value && !pwOk.value);

function edit(k: Field) {
  if (errs.value[k]) errs.value = { ...errs.value, [k]: undefined };
  apiErr.value = null;
}

function generate() {
  password.value = generatePassword();
  showPw.value = true;
  apiErr.value = null;
}

// API error code → field it belongs to
const FIELD_OF: Record<string, Field> = {
  USERNAME_EXISTS: "username",
  EMAIL_EXISTS: "email",
  ROLE_INVALID: "role",
  ROLE_LEVEL_DENIED: "role",
};

async function submit() {
  tried.value = true;
  errs.value = check();
  if (Object.values(errs.value).some(Boolean) || !pwOk.value) return;
  saving.value = true;
  apiErr.value = null;
  try {
    const email = form.email.trim();
    created.value = await userApi.register({
      username: form.username.trim(),
      password: password.value,
      fullName: form.fullName.trim(),
      ...(email ? { email } : {}),
      roles: [role.value],
    });
    tried.value = false;
  } catch (e) {
    const code = e instanceof ApiError && e.code ? e.code : "ERROR";
    const message = e instanceof Error ? e.message : String(e);
    apiErr.value = { code, message };
    const f = FIELD_OF[code];
    if (f) errs.value = { ...errs.value, [f]: code };
  } finally {
    saving.value = false;
  }
}

function reset() {
  Object.assign(form, EMPTY);
  password.value = "";
  showPw.value = false;
  tried.value = false;
  pwTouched.value = false;
  errs.value = {};
  apiErr.value = null;
}

function again() {
  reset();
  created.value = null;
}

const roleName = (code: string) => roles.value.find((r) => r.code === code)?.name ?? code;
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("register.subtitle") }}</template>
  </PageHeader>

  <div class="register">
    <!-- Form -->
    <template v-if="!created">
      <div v-if="apiErr" class="msg msg--error" role="alert">
        <strong>{{ apiErr.code }}</strong> · {{ apiErr.message }}
      </div>

      <!-- 1. Account -->
      <section class="card" aria-labelledby="reg-account">
        <h2 id="reg-account" class="card__title">1. {{ t("register.account") }}</h2>
        <div class="field-grid">
          <!-- help / error sits outside the <label> so it isn't read as part of the field's name -->
          <div v-for="f in fields" :key="f.key" class="field">
            <FormField :label="f.label" :required="f.required">
              <v-text-field
                v-model="form[f.key]"
                :type="f.type"
                :maxlength="f.max"
                autocomplete="off"
                :class="['gw-field', { 'font-mono': f.mono }]"
                density="compact"
                variant="outlined"
                hide-details
                :error="!!errs[f.key]"
                :aria-invalid="!!errs[f.key]"
                :aria-describedby="`reg-${f.key}-msg`"
                @update:model-value="edit(f.key)"
                @blur="touch(f.key)"
              />
            </FormField>
            <span v-if="errs[f.key]" :id="`reg-${f.key}-msg`" class="field-msg field-msg--error">{{ errs[f.key] }}</span>
            <span v-else :id="`reg-${f.key}-msg`" class="field-msg">{{ f.hint }}</span>
          </div>
        </div>
      </section>

      <!-- 2. Temporary password -->
      <section class="card card--tight" aria-labelledby="reg-password">
        <h2 id="reg-password" class="card__title">2. {{ t("register.tempPassword") }}</h2>
        <div class="pw-row">
          <FormField :label="t('register.password')" required class="pw-row__field">
            <v-text-field
              v-model="password"
              :type="showPw ? 'text' : 'password'"
              autocomplete="new-password"
              class="gw-field font-mono"
              density="compact"
              variant="outlined"
              hide-details
              :error="tried && !pwOk"
              :aria-invalid="tried && !pwOk"
              aria-describedby="reg-pw-rules reg-pw-msg"
              @update:model-value="apiErr = null"
              @blur="pwTouched = true"
            />
          </FormField>
          <BaseButton :aria-pressed="showPw" @click="showPw = !showPw">
            {{ showPw ? t("register.hide") : t("register.show") }}
          </BaseButton>
          <BaseButton @click="generate">{{ t("register.generate") }}</BaseButton>
        </div>
        <ul id="reg-pw-rules" class="rules">
          <li v-for="r in rules" :key="r.text" :class="{ 'rules__ok': r.ok }">
            <span aria-hidden="true">{{ r.ok ? "✓" : "•" }}</span> {{ r.text }}
          </li>
        </ul>
        <div id="reg-pw-msg" role="alert">
          <span v-if="pwError" class="field-msg field-msg--error">{{ pwError }}</span>
          <span v-else-if="pwPolicyBad" class="field-msg field-msg--error">
            PASSWORD_POLICY_INVALID · {{ t("register.err.policy") }}
          </span>
        </div>
        <p class="gw-footnote">{{ t("register.pwNote") }}</p>
      </section>

      <!-- 3. Role -->
      <section class="card card--tight" aria-labelledby="reg-role">
        <div class="card__head">
          <h2 id="reg-role" class="card__title">3. {{ t("register.role") }}</h2>
          <span class="hint">{{ t("register.roleHint") }}</span>
        </div>
        <v-progress-linear v-if="rolesLoading" indeterminate color="primary" :aria-label="t('common.loading')" />
        <div v-else-if="rolesError" class="msg msg--error roles-error" role="alert">
          <span>GET /roles · {{ rolesError }}</span>
          <BaseButton variant="outline-danger" size="xs" @click="loadRoles">{{ t("common.refresh") }}</BaseButton>
        </div>
        <p v-else-if="!roles.length" class="gw-footnote">{{ t("register.noRoles") }}</p>
        <div
          v-if="roles.length"
          class="role-grid"
          role="radiogroup"
          aria-labelledby="reg-role"
          :aria-describedby="errs.role ? 'reg-role-msg' : undefined"
        >
          <label v-for="r in roles" :key="r.code" :class="['role-option', { 'role-option--on': role === r.code }]">
            <input
              v-model="role"
              type="radio"
              name="reg-role"
              :value="r.code"
              class="role-option__radio"
              @change="edit('role')"
            />
            <span class="role-option__name">{{ r.name }}</span>
            <span class="role-option__code font-mono">{{ r.code }}</span>
          </label>
        </div>
        <span v-if="errs.role" id="reg-role-msg" class="field-msg field-msg--error" role="alert">{{ errs.role }}</span>
      </section>

      <div class="actions actions--end">
        <BaseButton @click="reset">{{ t("register.reset") }}</BaseButton>
        <BaseButton variant="primary" :loading="saving" @click="submit">{{ t("register.submit") }}</BaseButton>
      </div>
    </template>

    <!-- Done -->
    <section v-else class="card" aria-labelledby="reg-done">
      <div class="done-head" role="status">
        <span class="done-head__icon" aria-hidden="true"><v-icon icon="mdi-check" size="18" /></span>
        <h2 id="reg-done" class="done-head__title">{{ t("register.done.title") }}</h2>
      </div>
      <dl class="summary">
        <div>
          <dt>{{ t("register.done.username") }}</dt>
          <dd class="font-mono">{{ created.username }}</dd>
        </div>
        <div>
          <dt>{{ t("register.done.fullName") }}</dt>
          <dd>{{ created.full_name }}</dd>
        </div>
        <div>
          <dt>{{ t("register.done.email") }}</dt>
          <dd>{{ created.email || "-" }}</dd>
        </div>
        <div>
          <dt>{{ t("register.done.roles") }}</dt>
          <dd>{{ (created.roles ?? []).map((c) => `${roleName(c)} (${c})`).join(", ") }}</dd>
        </div>
        <div>
          <dt>{{ t("register.done.status") }}</dt>
          <dd><StatusBadge tone="warning">{{ t("register.done.mustChange") }}</StatusBadge></dd>
        </div>
      </dl>
      <p class="done-note">{{ t("register.done.note") }}</p>
      <div class="actions">
        <BaseButton variant="primary" @click="again">{{ t("register.done.again") }}</BaseButton>
        <BaseButton to="/users/change-password">{{ t("register.done.toPassword") }}</BaseButton>
      </div>
    </section>
  </div>
</template>

<style scoped>
.register {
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
.card--tight {
  gap: var(--gw-space-3);
}
.card__head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--gw-space-2);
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

/* Result messages */
.msg {
  padding: 10px var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  font-size: var(--gw-font-size-sm);
  overflow-wrap: anywhere;
}
.msg--error {
  background: var(--gw-danger-soft);
  color: var(--gw-danger);
}
.roles-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--gw-space-2);
}

/* 1. Account */
.field-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--gw-space-3);
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.field-msg {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.field-msg--error {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-danger);
}

/* 2. Password */
.pw-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--gw-space-2);
}
.pw-row__field {
  flex: 1 1 260px;
}
.rules {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--gw-space-1) var(--gw-space-3);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.rules__ok {
  color: var(--gw-badge-success-fg);
}
#reg-pw-msg:empty {
  display: none;
}

/* 3. Role */
.role-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
}
.role-option {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--gw-control-height);
  padding: var(--gw-space-3) 14px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface);
  cursor: pointer;
}
.role-option--on {
  border-color: var(--gw-primary);
  background: var(--gw-selected-row);
}
.role-option:focus-within {
  outline: 2px solid var(--gw-primary);
  outline-offset: 2px;
}
.role-option__radio {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--gw-primary);
}
.role-option__radio:focus-visible {
  outline: none;
}
.role-option__name {
  font-weight: 600;
}
.role-option__code {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-2);
}
.actions--end {
  justify-content: flex-end;
}

/* Done */
.done-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.done-head__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--gw-radius-pill);
  background: var(--gw-badge-success-bg);
  color: var(--gw-badge-success-fg);
}
.done-head__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}
.summary {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--gw-space-3);
  margin: 0;
  padding: var(--gw-space-3) 14px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-sm);
}
.summary dt {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.summary dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.done-note {
  margin: 0;
  font-size: var(--gw-font-size-sm);
  color: var(--gw-text-2);
}

@media (max-width: 600px) {
  .rules {
    grid-template-columns: minmax(0, 1fr);
  }
  .actions--end > * {
    flex: 1 1 auto;
  }
}
</style>
