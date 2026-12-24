<script setup lang="ts">
/**
 * API health and build info at /health-api. Not in any menu and needs no login,
 * so it can be opened when sign-in itself is failing.
 */
import dayjs from 'dayjs'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import LocaleSwitch from '@/components/LocaleSwitch.vue'
import { ApiError, BASE_URL, systemApi } from '@/api'

const { t } = useI18n()

const HEALTH_PATH = '/health'
const AUTO_SEC = 30

const appVersion = __APP_VERSION__
const buildTime = dayjs(__BUILD_TIME__).format('YYYY-MM-DD HH:mm:ss')
const mock = import.meta.env.VITE_MOCK === 'true'
const mode = import.meta.env.MODE
/** From the .env file of this mode; only the dev server's /api proxy uses it */
const proxyTarget = import.meta.env.VITE_API_PROXY_TARGET as string | undefined

const state = ref<'checking' | 'up' | 'down'>('checking')
const data = ref<Record<string, unknown> | null>(null)
const error = ref('')
/** HTTP status of a failed check (0 = no answer) */
const errorStatus = ref<number | null>(null)
const ms = ref<number | null>(null)
const checkedAt = ref<string | null>(null)
const loading = ref(false)
const auto = ref(true)

async function check() {
  loading.value = true
  const start = performance.now()
  try {
    data.value = { ...(await systemApi.health()) }
    error.value = ''
    errorStatus.value = null
    state.value = 'up'
  } catch (err) {
    data.value = null
    error.value = err instanceof Error ? err.message : String(err)
    errorStatus.value = err instanceof ApiError ? err.status : null
    state.value = 'down'
  } finally {
    ms.value = Math.round(performance.now() - start)
    checkedAt.value = dayjs().format('YYYY-MM-DD HH:mm:ss')
    loading.value = false
  }
}

let timer: ReturnType<typeof setInterval> | undefined
function schedule() {
  clearInterval(timer)
  if (auto.value) timer = setInterval(() => !loading.value && check(), AUTO_SEC * 1000)
}
watch(auto, schedule)
onMounted(() => {
  check()
  schedule()
})
onBeforeUnmount(() => clearInterval(timer))

const tone = computed(() => ({ checking: 'info', up: 'success', down: 'error' })[state.value])
const icon = computed(
  () => ({ checking: 'mdi-progress-clock', up: 'mdi-check-circle', down: 'mdi-alert-circle' })[state.value],
)
/** Fields the API returned, in its order */
const fields = computed(() => Object.entries(data.value ?? {}))
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))
</script>

<template>
  <v-main class="bg-background">
    <div class="locale-switch"><LocaleSwitch /></div>
    <v-container class="py-10" style="max-width: 760px">
      <div class="d-flex align-center flex-wrap ga-3 mb-6">
        <v-icon icon="mdi-heart-pulse" size="36" color="primary" />
        <div class="flex-grow-1">
          <div class="text-h5">{{ t('apiHealth.title') }}</div>
          <div class="text-medium-emphasis text-body-2">{{ t('apiHealth.subtitle', { path: BASE_URL + HEALTH_PATH }) }}</div>
        </div>
        <v-btn color="primary" variant="flat" prepend-icon="mdi-refresh" :loading="loading" @click="check">
          {{ t('common.refresh') }}
        </v-btn>
      </div>

      <v-alert :type="tone as 'info' | 'success' | 'error'" :icon="icon" variant="tonal" class="mb-6">
        <div class="text-subtitle-1 font-weight-medium">{{ t(`apiHealth.${state}`) }}</div>
        <div v-if="checkedAt" class="text-body-2">
          {{ t('apiHealth.checkedAt') }} {{ checkedAt }} · {{ ms }} ms
        </div>
      </v-alert>

      <v-card class="mb-6" elevation="1">
        <v-card-title class="text-subtitle-1">{{ t('apiHealth.api') }}</v-card-title>
        <v-table density="compact">
          <tbody>
            <tr>
              <th>{{ t('apiHealth.endpoint') }}</th>
              <td class="font-mono">GET {{ BASE_URL + HEALTH_PATH }}</td>
            </tr>
            <tr>
              <th>{{ t('apiHealth.responseTime') }}</th>
              <td class="font-mono">{{ ms === null ? '—' : `${ms} ms` }}</td>
            </tr>
            <tr v-for="[key, value] in fields" :key="key">
              <th class="font-mono">{{ key }}</th>
              <td class="font-mono">{{ show(value) }}</td>
            </tr>
            <tr v-if="state === 'down'">
              <th>{{ t('apiHealth.error') }}</th>
              <td class="text-error">
                <span v-if="errorStatus" class="font-mono">HTTP {{ errorStatus }} · </span>{{ error }}
              </td>
            </tr>
          </tbody>
        </v-table>
        <v-expansion-panels v-if="data" flat>
          <v-expansion-panel :title="t('apiHealth.raw')">
            <v-expansion-panel-text>
              <pre class="font-mono raw">{{ JSON.stringify(data, null, 2) }}</pre>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
      </v-card>

      <v-card class="mb-6" elevation="1">
        <v-card-title class="text-subtitle-1">{{ t('apiHealth.web') }}</v-card-title>
        <v-table density="compact">
          <tbody>
            <tr>
              <th>{{ t('apiHealth.version') }}</th>
              <td class="font-mono">v{{ appVersion }}</td>
            </tr>
            <tr>
              <th>{{ t('apiHealth.buildTime') }}</th>
              <td class="font-mono">{{ buildTime }}</td>
            </tr>
            <tr>
              <th>{{ t('apiHealth.mode') }}</th>
              <td class="font-mono">{{ mode }}</td>
            </tr>
            <tr>
              <th>{{ t('apiHealth.baseUrl') }}</th>
              <td class="font-mono">{{ BASE_URL }}</td>
            </tr>
            <tr>
              <th>
                VITE_API_PROXY_TARGET
                <div class="text-caption">{{ t('apiHealth.proxyTargetHint') }}</div>
              </th>
              <td class="font-mono">{{ proxyTarget || '—' }}</td>
            </tr>
            <tr>
              <th>{{ t('apiHealth.mock') }}</th>
              <td>{{ mock ? t('apiHealth.on') : t('apiHealth.off') }}</td>
            </tr>
          </tbody>
        </v-table>
      </v-card>

      <div class="d-flex align-center flex-wrap ga-4">
        <v-switch v-model="auto" color="primary" density="compact" hide-details :label="t('apiHealth.autoRefresh', { n: AUTO_SEC })" />
        <v-spacer />
        <v-btn variant="text" to="/login" prepend-icon="mdi-login">{{ t('apiHealth.toLogin') }}</v-btn>
      </div>
    </v-container>
  </v-main>
</template>

<style scoped>
.locale-switch {
  position: absolute;
  top: 16px;
  right: 16px;
}
th {
  width: 40%;
  font-weight: 500;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.raw {
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
}
</style>
