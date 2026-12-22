<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTheme } from 'vuetify'
import KeepAliveView from '@/components/KeepAliveView.vue'
import LocaleSwitch from '@/components/LocaleSwitch.vue'
import PageTabs from '@/components/PageTabs.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { usePageHeading } from '@/composables/usePageHeading'
import type { MenuItem } from '@/config/menu'
import { useAuthStore } from '@/stores/auth'
import { useI18n } from 'vue-i18n'
import { useMenuStore, type NavGroup, type NavItem } from '@/stores/menu'
import { useTabsStore } from '@/stores/tabs'

const auth = useAuthStore()
const menus = useMenuStore()
const tabs = useTabsStore()
const router = useRouter()
const route = useRoute()
const theme = useTheme()
const appVersion = __APP_VERSION__
const RAIL_KEY = 'gps-console-rail'
const drawer = ref(true)
// Full menu (as in the design) unless the user minimized it; remembered per browser
const rail = ref(readRail())

function readRail() {
  try {
    return localStorage.getItem(RAIL_KEY) === 'true'
  } catch {
    return false
  }
}

watch(rail, (v) => {
  try {
    localStorage.setItem(RAIL_KEY, String(v))
  } catch {
    // storage unavailable
  }
})

// Menus from the API only (empty until it loads)
const visibleMenu = computed<NavGroup[]>(() => menus.groups)

// API-only menus have no i18n key: show their menu_code
const { t, te } = useI18n()
const groupTitle = (g?: NavGroup) => (!g ? '' : te(`group.${g.code}`) ? t(`group.${g.code}`) : g.code)
const itemTitle = (i: NavItem) => (te(`menu.${i.name}`) ? t(`menu.${i.name}`) : i.title)

const heading = usePageHeading()
const page = computed(() => route.meta.menu as MenuItem | undefined)

function toggleTheme() {
  theme.global.name.value = theme.global.current.value.dark ? 'light' : 'dark'
}

async function logout() {
  await auth.logout(true)
  menus.clear()
  tabs.closeAll()
  router.push({ name: 'login' })
}
</script>

<template>
  <!-- Declared before the drawer so the header spans the full width, as in the design -->
  <v-app-bar flat border="b" class="app-header" height="56">
    <v-app-bar-nav-icon :aria-label="$t('layout.toggleMenu')" @click="drawer = !drawer" />
    <div class="brand">
      <span class="brand__logo" aria-hidden="true"><v-icon icon="mdi-map-marker-outline" size="18" /></span>
      <span class="brand__name">GPS Gateway Console</span>
    </div>
    <v-spacer />
    <LocaleSwitch />
    <v-btn v-tooltip="$t('layout.toggleTheme')" :aria-label="$t('layout.toggleTheme')" icon="mdi-theme-light-dark" variant="text" @click="toggleTheme" />
    <v-menu>
      <template #activator="{ props }">
        <v-btn v-bind="props" variant="text" class="user-btn">
          <span class="user-btn__name">{{ auth.user?.fullName || auth.user?.username }}</span>
          <StatusBadge v-if="auth.role" tone="primary" class="ms-2">{{ auth.role }}</StatusBadge>
          <v-icon icon="mdi-chevron-down" size="18" class="ms-1" />
        </v-btn>
      </template>
      <v-list density="compact">
        <v-list-item to="/account/change-password" prepend-icon="mdi-lock-reset" :title="$t('menu.account-change-password')" />
        <v-list-item prepend-icon="mdi-logout" :title="$t('layout.logout')" @click="logout" />
      </v-list>
    </v-menu>
    <template v-if="tabs.tabs.length" #extension>
      <PageTabs />
    </template>
  </v-app-bar>

  <!-- No browser right-click menu on the sidebar (no "open in new tab"); pages open as in-app tabs.
       v-navigation-drawer renders a <nav>; links get aria-current="page" from Vuetify's router link. -->
  <v-navigation-drawer
    v-model="drawer"
    :rail="rail"
    width="248"
    class="side-nav"
    :aria-label="$t('layout.menu')"
    @contextmenu.prevent
  >
    <!-- Rail: one icon per group, pages pop out on hover -->
    <v-list v-if="rail" density="compact" nav>
      <template v-for="group in visibleMenu" :key="group.code">
        <v-list-item
          v-if="group.single && group.items.length === 1"
          v-tooltip:end="groupTitle(group)"
          :to="group.items[0].path"
          :prepend-icon="group.icon"
          :aria-label="groupTitle(group)"
        />
        <v-menu v-else open-on-hover location="end" :close-delay="100">
          <template #activator="{ props }">
            <v-list-item
              v-bind="props"
              :prepend-icon="group.icon"
              :active="group.items.some((i) => i.path === route.path)"
              :aria-label="groupTitle(group)"
              color="primary"
            />
          </template>
          <v-list density="compact" min-width="220" class="side-nav__list">
            <v-list-subheader class="side-nav__group">{{ groupTitle(group) }}</v-list-subheader>
            <v-list-item
              v-for="item in group.items"
              :key="item.path"
              :to="item.path"
              :title="itemTitle(item)"
              class="side-nav__item"
            />
          </v-list>
        </v-menu>
      </template>
    </v-list>

    <!-- Full menu: group headings with their pages under them -->
    <v-list v-else density="compact" nav class="side-nav__list">
      <template v-for="group in visibleMenu" :key="group.code">
        <v-list-subheader class="side-nav__group">{{ groupTitle(group) }}</v-list-subheader>
        <v-list-item
          v-for="item in group.items"
          :key="item.path"
          :to="item.path"
          :title="itemTitle(item)"
          class="side-nav__item"
        />
      </template>
    </v-list>

    <template #append>
      <div class="side-nav__foot">
        <v-btn
          v-tooltip:end="$t(rail ? 'layout.expandMenu' : 'layout.minimizeMenu')"
          :aria-label="$t(rail ? 'layout.expandMenu' : 'layout.minimizeMenu')"
          :icon="rail ? 'mdi-chevron-double-right' : 'mdi-chevron-double-left'"
          variant="text"
          size="small"
          class="d-none d-md-flex"
          @click="rail = !rail"
        />
        <span v-if="!rail" class="side-nav__version">v{{ appVersion }}</span>
      </div>
    </template>
  </v-navigation-drawer>

  <v-main>
    <v-container fluid class="page">
      <PageHeader v-if="page && !page.ownHeader" :breadcrumb="heading.breadcrumb.value" :title="heading.title.value" />
      <KeepAliveView />
    </v-container>
  </v-main>
</template>

<style scoped>
.app-header {
  background: var(--gw-surface) !important;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.brand__logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: var(--gw-radius-control);
  background: var(--gw-primary);
  color: var(--gw-on-primary);
}
.brand__name {
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-btn {
  font-size: var(--gw-font-size-sm);
  font-weight: 400;
}
.user-btn__name {
  color: var(--gw-text-2);
}

.side-nav {
  background: var(--gw-bg) !important;
}
.side-nav__list {
  padding: var(--gw-space-4) var(--gw-space-3);
  background: transparent;
}
/* Group heading: small grey capitals */
.side-nav__group {
  min-height: 0 !important;
  padding: 18px 12px 6px !important;
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--gw-text-3);
  opacity: 1;
}
.side-nav__list > .side-nav__group:first-child {
  padding-top: 0 !important;
}
.side-nav__item {
  min-height: 40px !important;
  padding: 10px 12px !important;
  border-radius: var(--gw-radius-control) !important;
  color: var(--gw-text-2);
}
.side-nav__item :deep(.v-list-item-title) {
  font-size: var(--gw-font-size-sm);
  font-weight: 400;
}
/* Current page: blue text on a light blue fill */
.side-nav__item[aria-current='page'] {
  background: var(--gw-primary-soft);
  color: var(--gw-primary);
}
.side-nav__item[aria-current='page'] :deep(.v-list-item-title) {
  font-weight: 600;
}
.side-nav__item[aria-current='page'] :deep(.v-list-item__overlay) {
  opacity: 0;
}
.side-nav__foot {
  display: flex;
  align-items: center;
  gap: var(--gw-space-2);
  padding: var(--gw-space-2) var(--gw-space-3);
  border-top: 1px solid var(--gw-border);
}
.side-nav__version {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}

/* Full width (not the design's 1360px): monitoring tables are wide */
.page {
  padding: var(--gw-space-6);
}
</style>
