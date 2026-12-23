<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  ApiError,
  roleApi,
  userApi,
  type PermissionResponse,
  type RoleMenuPermission,
  type RoleOption,
} from "@/api";
import BaseButton from "@/components/ui/BaseButton.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { useNotify } from "@/composables/useNotify";
import { usePageHeading } from "@/composables/usePageHeading";
import { usePermission } from "@/composables/usePermission";
import { pages } from "@/config/menu";

/** A ticked (menu, permission) pair, as "MENU_CODE:permissionId" */
type Key = `${string}:${number}`;

const { t, te } = useI18n();
const heading = usePageHeading();
const notify = useNotify();
const { can } = usePermission();
const { loading, error, run } = useLoader();
/** Editing needs Update on this menu; without it the grid is read-only */
const editable = computed(() => can("update"));

const roles = ref<RoleOption[]>([]);
const role = ref<RoleOption>();
const permissions = ref<PermissionResponse[]>([]);
const menus = ref<RoleMenuPermission[]>([]);
/** What the API has now, and what the user ticked */
const saved = ref(new Set<Key>());
const draft = ref(new Set<Key>());
const saving = ref(false);
const saveError = ref<{ code: string; message: string }>();
/** "Save or cancel first" when switching role with unsaved changes */
const blocked = ref("");

const VIEW = computed(() => permissions.value.find((p) => p.permission_code === "VIEW")?.permission_id ?? 1);
const key = (m: RoleMenuPermission, p: number): Key => `${m.menu_code}:${p}`;

// Menu names: the API sends codes only; names come from the app's own menu config
function menuName(m: RoleMenuPermission) {
  if (m.parent_menu_id == null) return te(`group.${m.menu_code}`) ? t(`group.${m.menu_code}`) : m.menu_code;
  const page = pages.find((p) => p.code === m.menu_code);
  if (!page) return m.menu_code;
  return te(`menu.${page.name}`) ? t(`menu.${page.name}`) : page.title;
}

const isGroup = (m: RoleMenuPermission) => m.parent_menu_id == null;
/** allowed_roles set and this role is not in it: the API refuses grants on this menu */
const isLocked = (m: RoleMenuPermission) =>
  !!m.allowed_roles?.length && !m.allowed_roles.includes(role.value?.code ?? "");
const lockLabel = (m: RoleMenuPermission) =>
  t("roles.only", { roles: (m.allowed_roles ?? []).join(" / ") });

async function loadRoles() {
  // SUPER_ADMIN always has everything and cannot be edited, so it gets no tab
  const list = (await run(userApi.roles)) ?? [];
  roles.value = list
    .filter((r) => r.code !== "SUPER_ADMIN")
    .sort((a, b) => (a.role_level ?? 0) - (b.role_level ?? 0));
  if (roles.value.length) await pick(roles.value[0]!, true);
}

async function loadPermissions() {
  const r = role.value;
  if (!r) return;
  saveError.value = undefined;
  const res = await run(() => roleApi.permissions(r.id ?? r.code));
  if (!res) return;
  permissions.value = res.permissions ?? [];
  menus.value = res.menus ?? [];
  const now = new Set<Key>();
  for (const m of menus.value) for (const p of m.granted ?? []) now.add(key(m, p));
  saved.value = now;
  draft.value = new Set(now);
}

/** Pairs that differ from what is saved (only on menus this role may get) */
const dirtyCount = computed(() => {
  let n = 0;
  for (const m of menus.value) {
    if (isGroup(m) || isLocked(m)) continue;
    for (const p of m.available) if (saved.value.has(key(m, p)) !== draft.value.has(key(m, p))) n++;
  }
  return n;
});

async function pick(r: RoleOption, force = false) {
  if (!force && r.code === role.value?.code) return;
  if (!force && dirtyCount.value) {
    blocked.value = t("roles.saveFirst", { role: role.value?.code });
    return;
  }
  blocked.value = "";
  role.value = r;
  await loadPermissions();
}

function setDraft(next: Set<Key>) {
  draft.value = next;
  blocked.value = "";
  saveError.value = undefined;
}

// Ticking Create/Update/Delete/Export also ticks View; unticking View clears the row
function flip(m: RoleMenuPermission, p: number) {
  const next = new Set(draft.value);
  const k = key(m, p);
  if (next.has(k)) {
    next.delete(k);
    if (p === VIEW.value) m.available.forEach((q) => next.delete(key(m, q)));
  } else {
    next.add(k);
    if (m.available.includes(VIEW.value)) next.add(key(m, VIEW.value));
  }
  setDraft(next);
}

const allOn = (m: RoleMenuPermission) =>
  m.available.length > 0 && m.available.every((p) => draft.value.has(key(m, p)));

function toggleRow(m: RoleMenuPermission) {
  const next = new Set(draft.value);
  const on = !allOn(m);
  m.available.forEach((p) => (on ? next.add(key(m, p)) : next.delete(key(m, p))));
  setDraft(next);
}

function cancel() {
  setDraft(new Set(saved.value));
}

async function save() {
  const r = role.value;
  if (!r) return;
  // Only pairs in a menu's available list, on menus this role may get
  const body = menus.value.flatMap((m) =>
    isGroup(m) || isLocked(m)
      ? []
      : m.available.filter((p) => draft.value.has(key(m, p))).map((p) => ({ menuId: m.menu_id, permissionId: p })),
  );
  saving.value = true;
  saveError.value = undefined;
  try {
    await roleApi.updatePermissions(r.id ?? r.code, { permissions: body });
    saved.value = new Set(draft.value);
    notify.success(t("roles.saved", { role: r.code, id: r.id ?? "-", n: body.length }));
  } catch (e) {
    saveError.value = {
      code: e instanceof ApiError && e.code ? e.code : "ERROR",
      message: e instanceof Error ? e.message : String(e),
    };
  } finally {
    saving.value = false;
  }
}

onMounted(loadRoles);
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("roles.subtitle") }}</template>
  </PageHeader>

  <div class="page-stack">
    <div class="role-row">
      <div role="tablist" :aria-label="t('roles.tabs')" class="role-tabs">
        <button
          v-for="r in roles"
          :key="r.code"
          type="button"
          role="tab"
          :aria-selected="r.code === role?.code"
          :class="['role-tab', { 'role-tab--on': r.code === role?.code }]"
          @click="pick(r)"
        >
          <span class="role-tab__name">{{ r.name }}</span>
          <span class="role-tab__code">{{ t("roles.tabSub", { code: r.code, level: r.role_level ?? "-" }) }}</span>
        </button>
      </div>
      <span class="gw-footnote">{{ t("roles.tabsNote") }}</span>
    </div>

    <NoticeBox v-if="blocked" tone="warning">{{ blocked }}</NoticeBox>
    <NoticeBox v-if="error" tone="danger">{{ error }}</NoticeBox>
    <NoticeBox v-if="saveError" tone="danger">
      <span><strong>{{ saveError.code }}</strong> · {{ saveError.message }}</span>
    </NoticeBox>
    <NoticeBox v-if="role && !editable" tone="neutral">{{ t("roles.readOnly") }}</NoticeBox>
    <v-progress-linear v-if="loading" indeterminate color="primary" />

    <section v-if="menus.length" :aria-label="t('roles.tableLabel')" class="grid-card">
      <table class="grid">
        <thead>
          <tr>
            <th class="grid__menu">{{ t("roles.menu") }}</th>
            <th v-for="p in permissions" :key="p.permission_id" class="grid__perm">
              {{ p.permission_name }}
              <div class="grid__perm-code">{{ p.permission_code }}</div>
            </th>
            <th class="grid__all">{{ t("roles.wholeRow") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="m in menus"
            :key="m.menu_id"
            :class="{ 'grid__group': isGroup(m), 'grid__locked': !isGroup(m) && isLocked(m) }"
          >
            <td>
              <span :class="isGroup(m) ? 'grid__group-name' : 'grid__name'">{{ menuName(m) }}</span>
              <StatusBadge v-if="!isGroup(m) && m.allowed_roles?.length" tone="warning" class="grid__lock">
                {{ lockLabel(m) }}
              </StatusBadge>
              <div v-if="!isGroup(m)" class="grid__code">{{ m.menu_code }}</div>
            </td>
            <td v-for="p in permissions" :key="p.permission_id" class="grid__cell">
              <template v-if="!isGroup(m)">
                <label v-if="m.available.includes(p.permission_id)" class="grid__check">
                  <span class="d-sr-only">{{ menuName(m) }} {{ p.permission_name }}</span>
                  <input
                    type="checkbox"
                    :checked="!isLocked(m) && draft.has(key(m, p.permission_id))"
                    :disabled="isLocked(m) || !editable || saving"
                    @change="flip(m, p.permission_id)"
                  />
                </label>
                <span v-else class="grid__none" aria-hidden="true">–</span>
              </template>
            </td>
            <td class="grid__cell">
              <button
                v-if="!isGroup(m) && m.available.length"
                type="button"
                class="grid__row-btn"
                :disabled="isLocked(m) || !editable || saving"
                :aria-label="`${menuName(m)} ${allOn(m) ? t('roles.clear') : t('roles.all')}`"
                @click="toggleRow(m)"
              >
                {{ allOn(m) ? t("roles.clear") : t("roles.all") }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
    <p v-else-if="!loading && !roles.length" class="gw-footnote">{{ t("roles.noRoles") }}</p>

    <i18n-t keypath="roles.footnote" tag="p" class="gw-footnote" scope="global">
      <template #duplicate><strong>Duplicate</strong></template>
    </i18n-t>

    <!-- Unsaved changes: sticks to the bottom of the page while scrolling -->
    <div v-if="dirtyCount && editable" class="save-bar">
      <div class="save-bar__inner">
        <span>
          <i18n-t keypath="roles.dirty" scope="global">
            <template #n><strong>{{ dirtyCount }}</strong></template>
            <template #role>{{ role?.code }}</template>
          </i18n-t>
        </span>
        <div class="save-bar__actions">
          <BaseButton variant="secondary" :disabled="saving" @click="cancel">{{ t("roles.cancel") }}</BaseButton>
          <BaseButton :loading="saving" @click="save">{{ t("roles.save") }}</BaseButton>
        </div>
      </div>
    </div>
  </div>

</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}

/* Role tabs */
.role-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-3);
}
.role-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--gw-space-2);
}
.role-tab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-height: var(--gw-option-min-height);
  min-width: 160px;
  padding: var(--gw-space-2) var(--gw-space-4);
  font: inherit;
  font-size: var(--gw-font-size-sm);
  text-align: left;
  color: var(--gw-text);
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
  cursor: pointer;
}
.role-tab:focus-visible {
  outline: 2px solid var(--gw-primary);
  outline-offset: 2px;
}
.role-tab--on {
  color: var(--gw-primary);
  background: var(--gw-selected-row);
  border-color: var(--gw-primary);
}
.role-tab__name {
  font-weight: 600;
}
.role-tab__code {
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.role-tab--on .role-tab__code {
  color: var(--gw-primary);
}

/* Permission grid */
.grid-card {
  overflow-x: auto;
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-card);
}
.grid {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--gw-font-size-sm);
}
.grid th {
  padding: 10px 12px;
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  color: var(--gw-text-3);
  text-align: center;
  white-space: nowrap;
  border-bottom: 1px solid var(--gw-border);
}
.grid th.grid__menu {
  min-width: 260px;
  text-align: left;
}
.grid__perm {
  width: 92px;
}
.grid__all {
  width: 80px;
}
.grid__perm-code {
  font-family: var(--gw-font-mono);
  font-weight: 400;
}
.grid td {
  padding: 10px 12px;
  vertical-align: middle;
  border-bottom: 1px solid var(--gw-border-row);
}
.grid tbody tr:last-child td {
  border-bottom: 0;
}
.grid__group td {
  background: var(--gw-surface-muted);
}
.grid__group-name {
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--gw-text-3);
}
.grid__name {
  padding-left: var(--gw-space-3);
}
.grid__locked td {
  color: var(--gw-disabled);
  background: var(--gw-surface-muted);
}
.grid__lock {
  margin-left: 6px;
}
.grid__code {
  padding-left: var(--gw-space-3);
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.grid__cell {
  text-align: center;
}
.grid__check {
  display: inline-flex;
  padding: var(--gw-space-1);
  cursor: pointer;
}
.grid__check input {
  width: 18px;
  height: 18px;
  accent-color: var(--gw-primary);
  cursor: pointer;
}
.grid__check input:disabled {
  cursor: not-allowed;
}
.grid__none {
  color: var(--gw-input-border);
}
.grid__row-btn {
  min-height: 32px;
  padding: 0 10px;
  font: inherit;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-primary);
  background: var(--gw-surface);
  border: 1px solid var(--gw-input-border);
  border-radius: var(--gw-radius-control);
  cursor: pointer;
}
.grid__row-btn:disabled {
  color: var(--gw-disabled);
  cursor: not-allowed;
}

/* Save bar */
.save-bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  border-radius: var(--gw-radius-card) var(--gw-radius-card) 0 0;
  background: var(--gw-surface);
  border-top: 1px solid var(--gw-border);
  box-shadow: var(--gw-shadow-bar);
}
.save-bar__inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: var(--gw-space-3) var(--gw-space-5);
  font-size: var(--gw-font-size-sm);
}
.save-bar__actions {
  display: flex;
  gap: var(--gw-space-2);
}
</style>
