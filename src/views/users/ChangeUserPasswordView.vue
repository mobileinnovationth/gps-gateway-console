<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { ApiError, userApi, type RoleOption, type UserListItem, type UserListSummary } from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import BaseDialog from "@/components/ui/BaseDialog.vue";
import DataTable from "@/components/ui/DataTable.vue";
import FormField from "@/components/ui/FormField.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SearchInput from "@/components/ui/SearchInput.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useNotify } from "@/composables/useNotify";
import { usePageHeading } from "@/composables/usePageHeading";
import { useAuthStore } from "@/stores/auth";
import { formatDateTime } from "@/utils/format";
import { generatePassword, PASSWORD_MIN, passwordChecks } from "@/utils/password";

const { t } = useI18n();
const notify = useNotify();
const auth = useAuthStore();
const heading = usePageHeading();

// ---- Users (GET /users: only roles below the caller) + roles the caller may assign (GET /roles) ----
const users = ref<UserListItem[]>([]);
// Every user on one page by default, as before the redesign; 10/25/50/100 can be picked
const PAGE_SIZES = [10, 25, 50, 100, -1];
const pageSize = ref(-1);
const summary = ref<UserListSummary | undefined>();
const roles = ref<RoleOption[]>([]);
const loading = ref(false);
const loadError = ref("");

// ---- Tabs + search (the tab is sent as ?status=, the backend defaults to ACTIVE only) ----
type Tab = "active" | "disabled" | "all";
const tab = ref<Tab>("active");
const search = ref("");
const TAB_STATUS = { active: "ACTIVE", disabled: "INACTIVE", all: "ALL" } as const;

let seq = 0;
async function loadUsers() {
  const mine = ++seq;
  const res = await userApi.list(TAB_STATUS[tab.value]);
  if (mine !== seq) return; // a newer tab switch already won
  users.value = res.items;
  summary.value = res.summary;
}

async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const [, r] = await Promise.all([loadUsers(), userApi.roles()]);
    roles.value = [...(r ?? [])].sort((a, b) => (a.role_level ?? 0) - (b.role_level ?? 0));
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

watch(tab, async () => {
  loading.value = true;
  loadError.value = "";
  try {
    await loadUsers();
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
});

const isActive = (u: UserListItem) => u.status?.toUpperCase() === "ACTIVE";

// Counts come from the API summary; without one, count what was loaded
const tabs = computed(() => {
  const s = summary.value;
  const active = s?.ACTIVE ?? users.value.filter(isActive).length;
  const all = s?.ALL ?? users.value.length;
  const counts: Record<Tab, number> = { active, disabled: s?.INACTIVE ?? all - active, all };
  return (["active", "disabled", "all"] as const).map((value) => ({
    value,
    label: t(`userAdmin.tab.${value}`),
    count: counts[value],
  }));
});

const rows = computed(() => {
  const q = search.value.trim().toLowerCase();
  return users.value
    .filter((u) => tab.value === "all" || isActive(u) === (tab.value === "active"))
    .filter(
      (u) =>
        !q ||
        [u.username, u.full_name, u.email].some((v) => v?.toLowerCase().includes(q)),
    )
    .sort((a, b) => (b.role_level ?? 0) - (a.role_level ?? 0) || a.username.localeCompare(b.username));
});

// Fixed order (role level, then username), so no column sorting
const headers = computed(() => [
  { title: t("userAdmin.col.username"), key: "username", sortable: false },
  { title: t("userAdmin.col.name"), key: "full_name", sortable: false },
  { title: t("userAdmin.col.role"), key: "roles", sortable: false },
  { title: t("userAdmin.col.status"), key: "status", sortable: false },
  { title: t("userAdmin.col.lastLogin"), key: "last_login_at", sortable: false },
  { title: t("userAdmin.col.actions"), key: "actions", sortable: false, align: "end" as const },
]);

const scope = computed(() =>
  t("userAdmin.scope", {
    role: auth.role ?? "-",
    roles: roles.value.map((r) => r.code).join(" / ") || "-",
  }),
);

// ---- Dialog: reset password / change role / enable-disable ----
type Mode = "reset" | "role" | "status";
const dialog = ref(false);
const mode = ref<Mode>("reset");
const target = ref<UserListItem | null>(null);
const saving = ref(false);
const apiErr = ref<{ code: string; message: string } | null>(null);

const password = ref("");
const showPw = ref(false);
const tried = ref(false);
const role = ref("");

const checks = computed(() =>
  passwordChecks(password.value).map((c) => ({
    ok: c.ok,
    text: t(`register.rule.${c.key}`, { n: PASSWORD_MIN }),
  })),
);
const pwOk = computed(() => checks.value.every((c) => c.ok));

function open(m: Mode, u: UserListItem) {
  mode.value = m;
  target.value = u;
  apiErr.value = null;
  tried.value = false;
  password.value = "";
  showPw.value = false;
  role.value = u.roles?.[0] ?? "";
  dialog.value = true;
}

function close() {
  if (!saving.value) dialog.value = false;
}

function generate() {
  password.value = generatePassword();
  showPw.value = true;
  apiErr.value = null;
}

const title = computed(() => {
  if (mode.value === "status") {
    return t(target.value && isActive(target.value) ? "userAdmin.disable.title" : "userAdmin.enable.title");
  }
  return t(`userAdmin.${mode.value}.title`);
});

// "username · name · [now ROLE ·] METHOD /path", as in the design
const subtitle = computed(() => {
  const u = target.value;
  if (!u || mode.value === "status") return undefined;
  const who = [u.username, u.full_name].filter(Boolean).join(" · ");
  if (mode.value === "reset") return `${who} · POST /users/${u.user_id}/password`;
  return `${who} · ${t("userAdmin.role.now", { role: u.roles?.[0] ?? "-" })} · PUT /users/${u.user_id}/roles`;
});

const sameRole = computed(() => !!target.value && role.value === target.value.roles?.[0]);

async function confirm() {
  const u = target.value;
  if (!u) return;
  if (mode.value === "reset") {
    tried.value = true;
    if (!pwOk.value) return;
  }
  if (mode.value === "role" && (!role.value || role.value === u.roles?.[0])) {
    dialog.value = false;
    return;
  }
  saving.value = true;
  apiErr.value = null;
  try {
    let message: string;
    if (mode.value === "reset") {
      const res = await userApi.changePassword(u.user_id, password.value);
      message = res.message || t("userAdmin.reset.done", { username: u.username });
    } else if (mode.value === "role") {
      const res = await userApi.updateRoles(u.user_id, [role.value]);
      message = res.message || t("userAdmin.role.done", { username: u.username, role: role.value });
    } else {
      const enable = !isActive(u);
      const res = await userApi.setStatus(u.user_id, enable ? "ACTIVE" : "INACTIVE");
      message =
        res.message || t(enable ? "userAdmin.enable.done" : "userAdmin.disable.done", { username: u.username });
    }
    dialog.value = false;
    notify.success(message);
    await load();
  } catch (e) {
    apiErr.value = {
      code: e instanceof ApiError && e.code ? e.code : "ERROR",
      message: e instanceof Error ? e.message : String(e),
    };
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("userAdmin.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <NoticeBox v-if="loadError" tone="danger">
      <span class="load-error">
        <span>GET /users · {{ loadError }}</span>
        <BaseButton size="xs" icon="mdi-refresh" :loading="loading" @click="load">{{ t("common.refresh") }}</BaseButton>
      </span>
    </NoticeBox>

    <BaseCard :label="t('userAdmin.listLabel')" flush>
      <div class="toolbar">
        <SegmentedFilter v-model="tab" :options="tabs" :label="t('userAdmin.col.status')" tabs />
        <div class="toolbar__search">
          <SearchInput v-model="search" :label="t('userAdmin.searchLabel')" :placeholder="t('userAdmin.search')" />
        </div>
      </div>

      <DataTable
        :headers="headers"
        :items="rows"
        v-model:items-per-page="pageSize"
        item-value="user_id"
        :page-sizes="PAGE_SIZES"
        :loading="loading"
        :no-data-text="t(search.trim() ? 'userAdmin.noMatch' : 'userAdmin.empty')"
        :row-class="(u) => (isActive(u) ? undefined : 'row--off')"
        :min-width="900"
        small-headers
        class="users"
      >
        <template #footer-info>{{ scope }}</template>
        <template #item.username="{ item }">
          <span class="font-mono">{{ item.username }}</span>
        </template>
        <template #item.full_name="{ item }">
          {{ item.full_name }}
          <span class="cell-sub">{{ item.email || "-" }}</span>
        </template>
        <template #item.roles="{ item }">
          <span class="badges">
            <StatusBadge v-for="r in item.roles" :key="r" tone="primary" class="font-mono">{{ r }}</StatusBadge>
          </span>
        </template>
        <template #item.status="{ item }">
          <span class="badges">
            <StatusBadge :tone="isActive(item) ? 'success' : 'neutral'">
              {{ t(isActive(item) ? "userAdmin.status.active" : "userAdmin.status.disabled") }}
            </StatusBadge>
            <StatusBadge v-if="item.must_change_password" tone="warning">
              {{ t("userAdmin.status.mustChange") }}
            </StatusBadge>
          </span>
        </template>
        <template #item.last_login_at="{ item }">
          <span class="last-login">{{ item.last_login_at ? formatDateTime(item.last_login_at) : "-" }}</span>
        </template>
        <template #item.actions="{ item }">
          <span class="row-actions">
            <BaseButton size="xs" @click="open('reset', item)">{{ t("userAdmin.action.reset") }}</BaseButton>
            <BaseButton size="xs" @click="open('role', item)">{{ t("userAdmin.action.role") }}</BaseButton>
            <BaseButton
              v-if="isActive(item)"
              size="xs"
              variant="outline-danger"
              class="toggle-btn toggle-btn--off"
              @click="open('status', item)"
            >
              {{ t("userAdmin.action.disable") }}
            </BaseButton>
            <BaseButton v-else size="xs" class="toggle-btn toggle-btn--on" @click="open('status', item)">
              {{ t("userAdmin.action.enable") }}
            </BaseButton>
          </span>
        </template>
      </DataTable>
    </BaseCard>
  </div>

  <BaseDialog
    :open="dialog && !!target"
    :title="title"
    :subtitle="subtitle"
    :max-width="mode === 'status' ? 480 : 600"
    :close-disabled="saving"
    @close="close"
  >
    <template v-if="target">
      <NoticeBox v-if="apiErr" tone="danger">
        <span><strong>{{ apiErr.code }}</strong> · {{ apiErr.message }}</span>
      </NoticeBox>

      <!-- Reset password -->
      <template v-if="mode === 'reset'">
        <div class="pw-row">
          <FormField :label="t('userAdmin.reset.password')" required class="pw-row__field">
            <v-text-field
              v-model="password"
              :type="showPw ? 'text' : 'password'"
              autocomplete="new-password"
              class="gw-field font-mono"
              density="compact"
              variant="outlined"
              :error="tried && !pwOk"
              :aria-invalid="tried && !pwOk"
              aria-describedby="pw-rules"
              hide-details
              autofocus
              @update:model-value="apiErr = null"
            >
              <template #append-inner>
                <v-btn
                  :icon="showPw ? 'mdi-eye-off' : 'mdi-eye'"
                  :aria-label="showPw ? t('register.hide') : t('register.show')"
                  :aria-pressed="showPw"
                  variant="text"
                  size="small"
                  density="comfortable"
                  class="pw-eye"
                  @click="showPw = !showPw"
                />
              </template>
            </v-text-field>
          </FormField>
          <BaseButton @click="generate">{{ t("register.generate") }}</BaseButton>
        </div>
        <ul id="pw-rules" class="rules">
          <li v-for="c in checks" :key="c.text" :class="{ 'rules__ok': c.ok }">
            <span aria-hidden="true">{{ c.ok ? "✓" : "•" }}</span> {{ c.text }}
          </li>
        </ul>
        <NoticeBox tone="warning">{{ t("userAdmin.reset.note") }}</NoticeBox>
      </template>

      <!-- Change role -->
      <template v-else-if="mode === 'role'">
        <div role="radiogroup" :aria-label="title" class="role-list">
          <label v-for="r in roles" :key="r.code" :class="['role-opt', { 'role-opt--on': role === r.code }]">
            <input v-model="role" type="radio" name="user-role" :value="r.code" class="role-opt__radio" />
            <span class="role-opt__name">{{ r.name }}</span>
            <span class="role-opt__code font-mono">{{ r.code }}</span>
          </label>
          <p v-if="!roles.length" class="gw-footnote">{{ t("register.noRoles") }}</p>
        </div>
        <p class="gw-footnote">{{ t(sameRole ? "userAdmin.role.same" : "userAdmin.role.note") }}</p>
      </template>

      <!-- Enable / disable -->
      <template v-else>
        <p class="confirm-text">
          {{ t(isActive(target) ? "userAdmin.disable.text" : "userAdmin.enable.text", { username: target.username }) }}
        </p>
        <p class="gw-footnote font-mono">PATCH /users/{{ target.user_id }}/status</p>
      </template>
    </template>

    <template #actions>
      <BaseButton :disabled="saving" @click="close">{{ t("common.cancel") }}</BaseButton>
      <BaseButton
        :variant="mode === 'status' && target && isActive(target) ? 'danger' : 'primary'"
        :loading="saving"
        class="gw-dialog-btn--wide"
        @click="confirm"
      >
        {{
          mode === "reset"
            ? t("userAdmin.action.reset")
            : mode === "role"
              ? t("userAdmin.role.save")
              : title
        }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.load-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--gw-space-2);
}

/* Tabs + search above the table */
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: var(--gw-space-4) var(--gw-space-5);
}
.toolbar__search {
  flex: 0 1 300px;
  min-width: 220px;
}

/* Table cells */
.users :deep(.v-data-table__td) {
  vertical-align: middle;
}
.users :deep(tr.row--off > td) {
  background: var(--gw-surface-muted);
  color: var(--gw-text-3);
}
.cell-sub {
  display: block;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.badges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--gw-space-1);
}
.last-login {
  color: var(--gw-text-2);
  white-space: nowrap;
}
.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  white-space: nowrap;
}
.toggle-btn--off {
  border-color: var(--gw-danger-border);
}
.toggle-btn--on {
  color: var(--gw-badge-success-fg);
  border-color: color-mix(in srgb, var(--gw-badge-success-fg) 40%, var(--gw-surface));
}

/* Reset password */
.pw-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--gw-space-2);
}
.pw-row__field {
  flex: 1 1 260px;
}
.pw-eye {
  color: var(--gw-text-3);
}
.rules {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--gw-space-1) var(--gw-space-3);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.rules__ok {
  color: var(--gw-badge-success-fg);
}

/* Change role */
.role-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.role-opt {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  min-height: var(--gw-control-height);
  padding: var(--gw-space-3) 14px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  background: var(--gw-surface);
  cursor: pointer;
}
.role-opt--on {
  border-color: var(--gw-primary);
  background: var(--gw-selected-row);
}
.role-opt__radio {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--gw-primary);
}
.role-opt__name {
  font-weight: 600;
}
.role-opt__code {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}

/* Enable / disable */
.confirm-text {
  margin: 0;
  font-size: var(--gw-font-size);
  color: var(--gw-text);
}

@media (max-width: 600px) {
  .rules {
    grid-template-columns: minmax(0, 1fr);
  }
  .toolbar__search {
    flex: 1 1 100%;
  }
}
</style>
