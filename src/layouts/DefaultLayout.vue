<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTheme } from 'vuetify'
import KeepAliveView from '@/components/KeepAliveView.vue'
import LocaleSwitch from '@/components/LocaleSwitch.vue'
import PageTabs from '@/components/PageTabs.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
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
// Icon-only sidebar by default; remembered per browser
const rail = ref(readRail())

function readRail() {
  try {
    return localStorage.getItem(RAIL_KEY) !== 'false'
  } catch {
    return true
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
// Group of the current page, from GET /menus
const currentGroup = computed(() => groupTitle(menus.groupOf(route.path)))
const itemTitle = (i: NavItem) => (te(`menu.${i.name}`) ? t(`menu.${i.name}`) : i.title)

// Page heading (group / title); pages with ownHeader draw their own, with actions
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
  <!-- No browser right-click menu on the sidebar (no "open in new tab"); pages open as in-app tabs -->
  <v-navigation-drawer v-model="drawer" :rail="rail" width="280" :aria-label="$t('layout.menu')" @contextmenu.prevent>
    <v-list-item
      prepend-icon="mdi-map-marker-radius"
      title="GPS Gateway Console"
      :subtitle="`v${appVersion}`"
      class="py-3"
    />
    <v-divider />

    <!-- Rail: one icon per group, pages pop out on hover -->
    <v-list v-if="rail" density="compact" nav>
      <template v-for="group in visibleMenu" :key="group.code">
        <v-list-item
          v-if="group.single && group.items.length === 1"
          v-tooltip:end="groupTitle(group)"
          :to="group.items[0].path"
          :prepend-icon="group.icon"
        />
        <v-menu v-else open-on-hover location="end" :close-delay="100">
          <template #activator="{ props }">
            <v-list-item
              v-bind="props"
              :prepend-icon="group.icon"
              :active="group.items.some((i) => i.path === route.path)"
              color="primary"
            />
          </template>
          <v-list density="compact" min-width="220">
            <v-list-subheader>{{ groupTitle(group) }}</v-list-subheader>
            <v-list-item
              v-for="item in group.items"
              :key="item.path"
              :to="item.path"
              :title="itemTitle(item)"
              color="primary"
            />
          </v-list>
        </v-menu>
      </template>
    </v-list>

    <v-list v-else density="compact" nav>
      <template v-for="group in visibleMenu" :key="group.code">
        <v-list-item
          v-if="group.single && group.items.length === 1"
          :to="group.items[0].path"
          :prepend-icon="group.icon"
          :title="groupTitle(group)"
          color="primary"
        />
        <v-list-group v-else :value="group.code">
          <template #activator="{ props }">
            <v-list-item v-bind="props" :prepend-icon="group.icon" :title="groupTitle(group)" />
          </template>
          <v-list-item
            v-for="item in group.items"
            :key="item.path"
            :to="item.path"
            :title="itemTitle(item)"
            color="primary"
          />
        </v-list-group>
      </template>
    </v-list>
  </v-navigation-drawer>

  <v-app-bar flat border="b">
    <v-app-bar-nav-icon :aria-label="$t('layout.toggleMenu')" @click="drawer = !drawer" />
    <v-btn
      v-tooltip="$t(rail ? 'layout.expandMenu' : 'layout.minimizeMenu')"
      :aria-label="$t(rail ? 'layout.expandMenu' : 'layout.minimizeMenu')"
      :icon="rail ? 'mdi-chevron-double-right' : 'mdi-chevron-double-left'"
      variant="text"
      class="d-none d-md-flex"
      @click="rail = !rail"
    />
    <v-app-bar-title class="text-uppercase text-body-1">{{ currentGroup }}</v-app-bar-title>
    <v-spacer />
    <LocaleSwitch />
    <v-btn v-tooltip="$t('layout.toggleTheme')" :aria-label="$t('layout.toggleTheme')" icon="mdi-theme-light-dark" variant="text" @click="toggleTheme" />
    <v-menu>
      <template #activator="{ props }">
        <v-btn v-bind="props" variant="text" prepend-icon="mdi-account-circle">
          {{ auth.user?.fullName || auth.user?.username }}
          <v-chip size="x-small" class="ml-2" color="primary">{{ auth.role }}</v-chip>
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

  <v-main>
    <v-container fluid class="pa-6">
      <PageHeader v-if="page && !page.ownHeader" :breadcrumb="heading.breadcrumb.value" :title="heading.title.value" />
      <KeepAliveView />
    </v-container>
  </v-main>
</template>
