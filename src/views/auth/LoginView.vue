<script setup lang="ts">
import dayjs from 'dayjs'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import LocaleSwitch from '@/components/LocaleSwitch.vue'
import { ApiError, API_UNAVAILABLE, systemApi } from '@/api'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const appVersion = __APP_VERSION__
/** Build time in the viewer's local time zone */
const buildTime = dayjs(__BUILD_TIME__).format('YYYY-MM-DD HH:mm')

const username = ref('')
const password = ref('')
const showPassword = ref(false)
const loading = ref(false)
const error = ref('')
const required = (v: string) => !!v || t('common.required')

/** The API can't be reached: shown as a warning above the form */
const apiDown = ref(false)
const checking = ref(false)
const isUnavailable = (err: unknown) => err instanceof ApiError && err.code === API_UNAVAILABLE

/** Any answer from the API (even an error status) means it is up */
async function checkApi() {
  checking.value = true
  try {
    await systemApi.health()
    apiDown.value = false
  } catch (err) {
    apiDown.value = isUnavailable(err)
  } finally {
    checking.value = false
  }
}
onMounted(checkApi)

async function submit(e: Promise<{ valid: boolean }>) {
  if (!(await e).valid) return
  loading.value = true
  error.value = ''
  try {
    await auth.login(username.value, password.value)
    apiDown.value = false
    router.push((route.query.redirect as string) || '/dashboard')
  } catch (err) {
    apiDown.value = isUnavailable(err)
    if (!apiDown.value) error.value = err instanceof Error ? err.message : t('login.failed')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <v-main class="d-flex align-center justify-center bg-background">
    <div class="locale-switch"><LocaleSwitch /></div>
    <v-card width="400" class="pa-6" elevation="4">
      <div class="text-center mb-6">
        <v-icon icon="mdi-map-marker-radius" size="48" color="primary" />
        <div class="text-h5 mt-2">GPS Gateway Console</div>
        <div class="text-medium-emphasis">{{ t('login.subtitle') }}</div>
      </div>
      <v-alert v-if="apiDown" type="warning" variant="tonal" density="compact" icon="mdi-lan-disconnect" class="mb-4">
        {{ t('common.apiUnavailable') }}
        <template #append>
          <v-btn variant="text" size="small" :loading="checking" @click="checkApi">{{ t('common.retry') }}</v-btn>
        </template>
      </v-alert>
      <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-4">{{ error }}</v-alert>
      <v-form @submit.prevent="submit">
        <v-text-field v-model="username" :label="t('login.username')" prepend-inner-icon="mdi-account" :rules="[required]" />
        <v-text-field
          v-model="password"
          :label="t('login.password')"
          prepend-inner-icon="mdi-lock"
          :type="showPassword ? 'text' : 'password'"
          :append-inner-icon="showPassword ? 'mdi-eye-off' : 'mdi-eye'"
          :rules="[required]"
          @click:append-inner="showPassword = !showPassword"
        />
        <v-btn type="submit" color="primary" variant="flat" block size="large" :loading="loading">{{ t('login.submit') }}</v-btn>
      </v-form>
      <div class="text-center text-caption text-medium-emphasis mt-4">
        v{{ appVersion }} · {{ t('login.updated', { time: buildTime }) }}
      </div>
    </v-card>
  </v-main>
</template>

<style scoped>
.locale-switch {
  position: absolute;
  top: 16px;
  right: 16px;
}
</style>
