<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { AuditLogRow } from "@/api";
import DetailList from "@/components/ui/DetailList.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import { orDash } from "@/utils/format";
import JsonBlock from "@/views/proxy/JsonBlock.vue";
import { recordLink } from "./auditLog";

const props = defineProps<{ row?: AuditLogRow }>();
const open = defineModel<boolean>({ default: false });

const { t, te } = useI18n();

const fields = computed(() => {
  const r = props.row;
  if (!r) return [];
  return [
    { label: t("auditLog.col.user"), value: r.username, mono: true },
    { label: "IP", value: orDash(r.ipAddress), mono: true },
  ];
});

const link = computed(() => {
  const r = props.row;
  const to = r && recordLink(r);
  const key = `auditLog.link.${r?.module}`;
  return to && te(key) ? { to, text: t(key) } : undefined;
});
</script>

<template>
  <SideSheet v-model="open" :width="520">
    <template v-if="row" #title>
      <span class="font-mono">{{ row.module }}</span> · {{ row.action }}
    </template>
    <template v-if="row" #subtitle>audit_id {{ row.id }} · {{ row.createdAt }}</template>

    <template v-if="row">
      <DetailList :items="fields" :label-width="120" />
      <JsonBlock :label="t('auditLog.detail')" :value="row.detail" />
      <router-link v-if="link" :to="link.to" class="link" @click="open = false">{{ link.text }}</router-link>
    </template>
  </SideSheet>
</template>

<style scoped>
.link {
  font-size: var(--gw-font-size-sm);
}
</style>
