<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { AppStatusItem } from "@/api";
import SideSheet from "@/components/ui/SideSheet.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { BADGE_TONE, durText, healthTone, jobView, statusLabel } from "./appStatus";

const props = defineProps<{
  app?: AppStatusItem;
  /** Jobs that run inside this app (e.g. Gen FEL / Gen FEP / Transmitter in master_gateway) */
  jobs: AppStatusItem[];
  /** "8 วิที่แล้ว", kept fresh by the page */
  ago: string;
}>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();

const config = computed(() => JSON.stringify(props.app?.config ?? {}, null, 2));
const job = computed(() => (props.app?.job ? jobView(props.app, props.app.job) : undefined));
const jobRows = computed(() => props.jobs.filter((j) => j.job).map((j) => ({ app: j, ...jobView(j, j.job!) })));
</script>

<template>
  <SideSheet v-model="open" :width="520">
    <template v-if="app" #title>{{ app.appName }}</template>
    <template v-if="app" #subtitle>
      <span class="font-mono">{{ app.appId }}</span>
    </template>

    <template v-if="app">
      <dl class="facts">
        <dt>{{ t("appStatus.sheet.status") }}</dt>
        <dd>
          <StatusBadge :tone="BADGE_TONE[healthTone(app)]">{{ statusLabel(app) }}</StatusBadge>
        </dd>
        <dt>{{ t("appStatus.sheet.lastRun") }}</dt>
        <dd>{{ app.processTime ?? "-" }} ({{ ago }})</dd>
        <dt>{{ t("appStatus.sheet.startEnd") }}</dt>
        <dd>{{ app.startTime ?? "-" }} → {{ app.endTime ?? "-" }}</dd>
        <dt>{{ t("appStatus.sheet.duration") }}</dt>
        <dd>{{ durText(app.durationSec) }}</dd>
        <dt>{{ t("appStatus.sheet.version") }}</dt>
        <dd class="font-mono">{{ app.version }}</dd>
      </dl>

      <div>
        <div class="block-title">app_config</div>
        <pre class="config font-mono">{{ config }}</pre>
      </div>

      <section v-if="jobRows.length" class="jobs" aria-labelledby="ap-jobs-title">
        <div id="ap-jobs-title" class="block-title">{{ t("appStatus.sheet.jobsIn", { id: app.appId }) }}</div>
        <article v-for="j in jobRows" :key="j.app.appId" class="job">
          <div class="job__head">
            <div>
              <div class="job__name">{{ j.app.appName }}</div>
              <div class="job__id font-mono">{{ j.app.appId }}</div>
            </div>
            <StatusBadge :tone="BADGE_TONE[j.tone]">{{ j.pill }}</StatusBadge>
          </div>
          <div>
            <div class="job__bar-text">
              <span>{{ j.barLabel }}</span>
              <span class="tabular">{{ j.barValue }}</span>
            </div>
            <div class="job__track" aria-hidden="true">
              <div :class="['job__bar', `job__bar--${j.tone}`]" :style="{ width: `${j.pct}%` }" />
            </div>
          </div>
          <div class="job__count">{{ j.count }}</div>
        </article>
      </section>

      <dl v-if="job" class="facts facts--boxed">
        <dt>{{ t("appStatus.sheet.enabled") }}</dt>
        <dd>{{ job.enabled }}</dd>
        <dt>{{ t("appStatus.sheet.cycle") }}</dt>
        <dd>{{ job.cycle }}</dd>
        <dt>{{ t("appStatus.sheet.durationCycle") }}</dt>
        <dd>{{ job.barValue }} · {{ job.pill }}</dd>
        <dt>{{ job.countLabel }}</dt>
        <dd>{{ job.countValue }}</dd>
      </dl>
    </template>
  </SideSheet>
</template>

<style scoped>
.facts {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  gap: var(--gw-space-2) var(--gw-space-3);
  margin: 0;
  font-size: var(--gw-font-size-sm);
}
.facts dt {
  color: var(--gw-text-3);
}
.facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.facts--boxed {
  padding: var(--gw-space-3) 14px;
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface-muted);
}
.block-title {
  margin-bottom: 6px;
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
}
.config {
  margin: 0;
  padding: var(--gw-space-3);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-2xs);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
.jobs {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
}
.jobs .block-title {
  margin-bottom: 0;
}
.job {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
  padding: var(--gw-space-3) 14px;
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-box);
}
.job__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--gw-space-2);
}
.job__name {
  font-weight: 600;
}
.job__id {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.job__bar-text {
  display: flex;
  justify-content: space-between;
  gap: var(--gw-space-2);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
}
.job__track {
  height: 6px;
  margin-top: var(--gw-space-1);
  overflow: hidden;
  border-radius: var(--gw-radius-pill);
  background: var(--gw-border-row);
}
.job__bar {
  height: 100%;
  border-radius: var(--gw-radius-pill);
}
.job__bar--ok {
  background: var(--gw-badge-success-fg);
}
.job__bar--warn {
  background: var(--gw-badge-warning-fg);
}
.job__bar--bad {
  background: var(--gw-danger);
}
.job__bar--off {
  background: var(--gw-text-2);
}
.job__count {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.tabular {
  font-variant-numeric: tabular-nums;
}
</style>
