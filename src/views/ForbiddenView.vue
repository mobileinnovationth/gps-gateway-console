<script setup lang="ts">
import BaseButton from '@/components/ui/BaseButton.vue'
</script>

<!-- No access, as in the design: a card saying ไม่มีสิทธิ์เข้าเมนูนี้ -->
<template>
  <section class="no-access" role="alert">
    <v-icon icon="mdi-shield-lock-outline" size="32" class="no-access__icon" aria-hidden="true" />
    <div class="no-access__title">{{ $t('forbidden.title') }}</div>
    <div class="no-access__text">{{ $t('forbidden.text') }}</div>
    <BaseButton variant="primary" to="/dashboard" class="mt-5">{{ $t('forbidden.back') }}</BaseButton>
  </section>
</template>

<style scoped>
.no-access {
  padding: 40px var(--gw-space-6);
  text-align: center;
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-card);
}
.no-access__icon {
  margin-bottom: var(--gw-space-2);
  color: var(--gw-text-3);
}
.no-access__title {
  font-size: 18px;
  font-weight: 600;
}
.no-access__text {
  margin-top: var(--gw-space-1);
  color: var(--gw-text-2);
}
</style>
