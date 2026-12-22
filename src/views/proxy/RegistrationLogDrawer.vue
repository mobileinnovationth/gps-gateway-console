<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { RegistrationLogRow } from "@/api";
import DetailList from "@/components/ui/DetailList.vue";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { orDash } from "@/utils/format";
import JsonBlock from "./JsonBlock.vue";
import { RESULT_TONE, stamp } from "./registration";

const props = defineProps<{ row?: RegistrationLogRow }>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();

const fields = computed(() => {
  const r = props.row;
  if (!r) return [];
  return [
    { label: t("devReg.col.device"), value: `${r.serialNo} · ${orDash(r.plateNo)} · mId ${r.mId}` },
    { label: "deviceID", value: orDash(r.deviceId), mono: true },
    { label: "IMEI", value: orDash(r.imeiNo), mono: true },
    // No status: the request never reached the destination
    { label: "HTTP", value: r.httpStatus ?? t("devRegLog.notCalled"), mono: true },
  ];
});

const assignLink = computed(() => ({
  name: "proxy-assign-destination",
  query: { serial: props.row?.serialNo ?? "" },
}));
</script>

<template>
  <SideSheet v-model="open">
    <template v-if="row" #title>
      {{ row.proxyCode }} · {{ row.action }}
      <StatusBadge :tone="RESULT_TONE[row.result]">{{ row.result }}</StatusBadge>
    </template>
    <template v-if="row" #subtitle>
      logId {{ row.logId }} · {{ stamp(row.createdAt) }} · {{ t("devReg.by") }} {{ orDash(row.createdBy) }}
    </template>

    <template v-if="row">
      <DetailList :items="fields" :label-width="120" />
      <div v-if="row.errorMessage" class="error-box" role="alert">
        <strong>errorMessage</strong>
        <div class="error-box__text">{{ row.errorMessage }}</div>
      </div>
      <JsonBlock :label="t('devRegLog.requestPayload')" :hint="t('devRegLog.payloadHint')" :value="row.payload" />
      <JsonBlock label="Response" :value="row.response" />
      <router-link :to="assignLink" class="link" @click="open = false">{{ t("devRegLog.toAssign") }} →</router-link>
    </template>
  </SideSheet>
</template>

<style scoped>
.error-box {
  padding: 10px var(--gw-space-3);
  border-radius: var(--gw-radius-control);
  background: var(--gw-danger-soft);
  color: var(--gw-danger);
  font-size: var(--gw-font-size-sm);
}
.error-box__text {
  margin-top: 2px;
  word-break: break-word;
}
.link {
  font-size: var(--gw-font-size-sm);
}
</style>
