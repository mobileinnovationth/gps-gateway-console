<script setup lang="ts">
import { watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useNotify } from '@/composables/useNotify'
import { tr } from '@/i18n'

const { state } = useNotify()
const { locale } = useI18n()
const route = useRoute()
/** `npm run dev:mock`: every API answer comes from src/mock */
const isMock = import.meta.env.VITE_MOCK === 'true'

// Follow the current language and page
watchEffect(() => {
  document.documentElement.lang = locale.value
  const title = route.meta.title as string | undefined
  document.title = title ? `${tr(title)} | GPS Gateway Console` : 'GPS Gateway Console'
})
</script>

<template>
  <v-app>
    <router-view />
    <div v-if="isMock" class="mock-badge"><v-icon icon="mdi-flask-outline" size="small" /> MOCK DATA · ข้อมูลจำลอง</div>
    <v-snackbar v-model="state.show" :color="state.color" timeout="4000" location="top right">
      {{ state.text }}
    </v-snackbar>
  </v-app>
</template>

<style scoped>
.mock-badge {
  position: fixed;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  z-index: 3000;
  pointer-events: none;
  padding: 4px 14px;
  border-radius: 999px;
  background: #e65100;
  color: #fff;
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  box-shadow: 0 2px 8px rgb(0 0 0 / 30%);
}
</style>
