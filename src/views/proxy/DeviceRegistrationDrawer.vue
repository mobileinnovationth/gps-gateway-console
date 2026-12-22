<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { DeviceRegistrationRow } from "@/api";
import DetailList from "@/components/ui/DetailList.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { orDash } from "@/utils/format";
import JsonBlock from "./JsonBlock.vue";
import { ACTION_TONE, stamp } from "./registration";

const props = defineProps<{ row?: DeviceRegistrationRow }>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();

const fields = computed(() => {
  const r = props.row;
  if (!r) return [];
  const by = (at: string | null, who: string | null) => `${stamp(at)} · ${t("devReg.by")} ${orDash(who)}`;
  return [
    { label: "deviceID", value: orDash(r.deviceId), mono: true },
    { label: "IMEI", value: orDash(r.imeiNo), mono: true },
    { label: t("col.category"), value: orDash(r.categoryId), mono: true },
    { label: "regRef", value: orDash(r.regRef), mono: true },
    { label: t("devReg.col.registeredAt"), value: by(r.registeredAt, r.registeredBy) },
    { label: t("col.updatedAt"), value: by(r.updatedAt, r.updatedBy) },
  ];
});

const logLink = computed(() => ({
  name: "proxy-device-registration-log",
  query: { mId: String(props.row?.mId ?? ""), proxyCode: props.row?.proxyCode ?? "" },
}));
const assignLink = computed(() => ({
  name: "proxy-assign-destination",
  query: { serial: props.row?.serialNo ?? "" },
}));
</script>

<template>
  <SideSheet v-model="open">
    <template v-if="row" #title>
      {{ row.proxyCode }} · <span class="font-mono">{{ row.serialNo }}</span>
    </template>
    <template v-if="row" #subtitle>
      {{ orDash(row.plateNo) }} · mId {{ row.mId }} ·
      <StatusBadge :tone="ACTION_TONE[row.lastAction]">{{ row.lastAction }}</StatusBadge>
    </template>

    <template v-if="row">
      <DetailList :items="fields" />
      <JsonBlock label="Payload" :hint="t('devReg.payloadHint')" :value="row.payload" />
      <JsonBlock label="Response" :value="row.response" />
      <div class="links">
        <router-link :to="logLink" @click="open = false">{{ t("devReg.toLog") }} →</router-link>
        <router-link :to="assignLink" @click="open = false">{{ t("devReg.toAssign") }} →</router-link>
      </div>
    </template>
  </SideSheet>
</template>

<style scoped>
.links {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: var(--gw-font-size-sm);
}
</style>
