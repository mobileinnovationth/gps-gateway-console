import type { Driver, DriveStep } from 'driver.js'
import { onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { pageTours } from '@/config/tours'

const SEEN_KEY = 'gps-console-tour-seen'

/** Layout tour in order: each step points at the element with data-tour="<name>"; texts are i18n `tour.steps.<name>` */
const LAYOUT_STEPS = ['menu', 'expand', 'tabs', 'language', 'theme', 'account', 'help'] as const

function seen() {
  try {
    return localStorage.getItem(SEEN_KEY) === 'true'
  } catch {
    return true // storage unavailable: don't show the tour on every visit
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, 'true')
  } catch {
    // storage unavailable
  }
}

const hasSize = (r: DOMRect) => r.width > 0 && r.height > 0

/** Layout targets may be missing or slid out of view: no tab open, sidebar closed, buttons left out on a phone */
function onScreen(el: Element) {
  const r = el.getBoundingClientRect()
  return hasSize(r) && r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight
}

/** First visible match inside the page (it may still be below the fold: driver.js scrolls to it) */
const findInPage = (selector: string) =>
  [...(document.querySelector('.v-main')?.querySelectorAll(selector) ?? [])].find((el) => hasSize(el.getBoundingClientRect()))

/** Guided tours (driver.js, loaded only when a tour opens): the layout, and each page in config/tours.ts. */
export function useTour() {
  const { t, te } = useI18n()
  const route = useRoute()
  let tour: Driver | undefined
  let starting = false
  let unmounted = false

  function layoutSteps(): DriveStep[] {
    return LAYOUT_STEPS.flatMap((name) => {
      // Sidebar closed: point at the button that opens it
      const targets = name === 'menu' ? ['menu', 'menu-toggle'] : [name]
      const element = targets.map((n) => document.querySelector(`[data-tour="${n}"]`)).find((el) => el && onScreen(el))
      if (!element) return []
      return [{ element, popover: { title: t(`tour.steps.${name}.title`), description: t(`tour.steps.${name}.text`) } }]
    })
  }

  function pageSteps(): DriveStep[] {
    const name = String(route.name)
    const own = pageTours[name]
    if (!own) return []
    const text = (key: string, part: 'title' | 'text') => {
      const mine = `tour.pages.${name}.${key}.${part}`
      return t(te(mine, 'en') ? mine : `tour.common.${key}.${part}`)
    }
    const about = { title: t(String(route.meta.title)), description: text('about', 'text') }
    return [
      { element: () => findInPage('h1') as Element, popover: about },
      ...Object.entries(own)
        .filter(([, selector]) => findInPage(selector))
        .map(([key, selector]) => ({
          // Looked up again when the step opens: an auto refresh may have redrawn the table
          element: () => findInPage(selector) as Element,
          popover: { title: text(key, 'title'), description: text(key, 'text') },
        })),
    ]
  }

  async function run(getSteps: () => DriveStep[]) {
    if (starting || tour?.isActive()) return false
    starting = true
    try {
      const [{ driver }] = await Promise.all([import('driver.js'), import('driver.js/dist/driver.css')])
      const steps = unmounted ? [] : getSteps()
      if (!steps.length) return false
      tour = driver({
        steps,
        showProgress: true,
        progressText: '{{current}} / {{total}}',
        nextBtnText: t('tour.next'),
        prevBtnText: t('tour.prev'),
        doneBtnText: t('tour.done'),
        popoverClass: 'app-tour',
        stagePadding: 4,
        // Highlighted controls only get pointed at; using them would open menus under the overlay
        disableActiveInteraction: true,
        // driver.js counts an element under the fixed app bar as visible; scroll-padding in app.css keeps it clear
        onHighlightStarted: (el) => {
          if (el?.closest('.v-main')) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        },
      })
      tour.drive()
      return true
    } finally {
      starting = false
    }
  }

  async function startLayout() {
    if (await run(layoutSteps)) markSeen()
  }

  /** The layout tour opens by itself once per browser; afterwards only from the help button */
  async function startOnce() {
    if (!seen()) await startLayout()
  }

  const startPage = () => run(pageSteps)
  const hasPageTour = () => String(route.name) in pageTours

  // Leaving the page (browser Back), signing out or an expired session: take the overlay away
  watch(() => route.name, () => tour?.destroy())
  onBeforeUnmount(() => {
    unmounted = true
    tour?.destroy()
  })

  return { startLayout, startOnce, startPage, hasPageTour }
}
