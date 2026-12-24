import { createRouter, createWebHistory } from 'vue-router'
import { pages } from '@/config/menu'
import { useAuthStore } from '@/stores/auth'
import { useMenuStore } from '@/stores/menu'
import { useTabsStore } from '@/stores/tabs'
import DefaultLayout from '@/layouts/DefaultLayout.vue'

/** Always reachable when signed in, even before GET /menus works (first login must change the password) */
export const CHANGE_PASSWORD_PATH = '/account/change-password'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/auth/LoginView.vue'),
      meta: { public: true, title: 'login.title' },
    },
    // Opened only by typing the URL: not in any menu, no login needed (works while sign-in is broken)
    {
      path: '/health-api',
      name: 'health-api',
      component: () => import('@/views/ApiHealthView.vue'),
      meta: { public: true, title: 'apiHealth.title' },
    },
    {
      path: '/',
      component: DefaultLayout,
      redirect: '/dashboard',
      children: [
        ...pages.map((item) => ({
          path: item.path,
          name: item.name,
          component: item.component,
          // title is an i18n key; the group comes from GET /menus (menu store)
          meta: { title: `menu.${item.name}`, menu: item },
        })),
        {
          path: '/forbidden',
          name: 'forbidden',
          component: () => import('@/views/ForbiddenView.vue'),
          meta: { title: 'forbidden.pageTitle' },
        },
        // Menus from GET /menus with no page here yet; any other unknown path goes to /dashboard
        {
          path: '/:pathMatch(.*)*',
          name: 'not-available',
          component: () => import('@/views/NotAvailableView.vue'),
          meta: { title: 'notAvailable.pageTitle' },
        },
      ],
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (to.meta.public) return auth.isAuthenticated && to.name === 'login' ? '/dashboard' : true
  if (!auth.isAuthenticated) return { name: 'login', query: { redirect: to.fullPath } }
  // Password must be changed first (PASSWORD_CHANGE_REQUIRED): nothing else is reachable, menus can't load
  if (to.path === CHANGE_PASSWORD_PATH) return true
  if (auth.mustChangePassword) return CHANGE_PASSWORD_PATH

  const menus = useMenuStore()
  await menus.load()
  // GET /menus itself may answer PASSWORD_CHANGE_REQUIRED
  if (auth.mustChangePassword) return CHANGE_PASSWORD_PATH

  if (to.name === 'not-available') return menus.allows(to.path) ? true : '/dashboard'
  if (!to.meta.menu) return true

  // Only pages the menu API returned; if it failed, nothing is granted (retried on the next navigation)
  if (menus.allows(to.path)) return true
  // The default landing page may not be granted: go to the first page that is
  const first = menus.firstPage
  return to.path === '/dashboard' && first ? first : { name: 'forbidden' }
})

router.afterEach((to, _from, failure) => {
  if (!failure) useTabsStore().open(to)
})

export default router
