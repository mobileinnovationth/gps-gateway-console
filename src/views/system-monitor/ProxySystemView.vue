<script setup lang="ts">
/**
 * System Monitor / Proxy System (design SysProxy.dc.html): the FEL / FEP generators and,
 * per destination line (tmId × Gen), what was sent last. Read only, auto refresh every minute.
 */
import dayjs from "dayjs";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { sysProxyApi, type SysProxyAlertStatus, type SysProxyDestination, type SysProxyGenerator } from "@/api";
import AutoRefreshControl from "@/components/ui/AutoRefreshControl.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import DataTable from "@/components/ui/DataTable.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useAutoRefresh } from "@/composables/useAutoRefresh";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";

type Filter = "ALL" | SysProxyAlertStatus;

const STATUSES: SysProxyAlertStatus[] = ["ALERT", "WAIT", "OK"];
const STATUS_TONE: Record<SysProxyAlertStatus, BadgeTone> = { ALERT: "danger", WAIT: "warning", OK: "success" };
/** Minutes from which a "x min ago" turns red */
const WARN_MIN = 10;
/** Replies longer than this are cut until clicked */
const REPLY_MAX = 44;

const { t } = useI18n();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

const generators = ref<SysProxyGenerator[]>([]);
const destinations = ref<SysProxyDestination[]>([]);
const loadedAt = ref("");
const filter = ref<Filter>("ALL");
/** Key of the line whose reply is shown in full (one at a time) */
const openReply = ref<string | null>(null);

async function load() {
  reset();
  const res = await run(sysProxyApi.get);
  // On error the last data stays, with the error notice above it
  if (!res) return;
  generators.value = res.generators ?? [];
  destinations.value = res.destinations ?? [];
  loadedAt.value = res.serverTime || dayjs().format("YYYY-MM-DD HH:mm:ss");
}

onMounted(load);
// No drawer / dialog on this page; filters and the open reply are kept across refreshes
const { interval, countdown, reset } = useAutoRefresh(load, { loading });

const lineKey = (r: SysProxyDestination) => `${r.tmId}|${r.categoryId}`;

const counts = computed(() => {
  const c: Record<Filter, number> = { ALL: destinations.value.length, ALERT: 0, WAIT: 0, OK: 0 };
  for (const r of destinations.value) if (r.alertStatus in c) c[r.alertStatus]++;
  return c;
});

const filterOptions = computed(() =>
  (["ALL", ...STATUSES] as Filter[]).map((value) => ({
    value,
    label: value === "ALL" ? t("sysProxy.all") : value,
    count: counts.value[value],
  })),
);

// ALERT → WAIT → OK, then the longest since a successful send first
const rows = computed(() =>
  destinations.value
    .filter((r) => filter.value === "ALL" || r.alertStatus === filter.value)
    .sort(
      (a, b) =>
        STATUSES.indexOf(a.alertStatus) - STATUSES.indexOf(b.alertStatus) ||
        (b.successDiffM ?? 0) - (a.successDiffM ?? 0),
    ),
);

const headers = computed(() => [
  { title: t("sysProxy.col.proxy"), key: "proxyCode", sortable: false },
  { title: t("sysProxy.col.gen"), key: "categoryId", sortable: false },
  { title: t("sysProxy.col.box"), key: "mId", sortable: false },
  { title: t("sysProxy.col.vehicles"), key: "vehicleCount", sortable: false, align: "end" as const },
  { title: t("sysProxy.col.record"), key: "recordTime", sortable: false },
  { title: t("sysProxy.col.success"), key: "lastSuccessTime", sortable: false },
  { title: t("sysProxy.col.reply"), key: "sentMsgReply", sortable: false },
  { title: t("sysProxy.col.status"), key: "alertStatus", sortable: false },
]);

const durationMs = (ms: number | null) =>
  ms == null ? "-" : ms >= 1000 ? t("sysProxy.sec", { n: (ms / 1000).toFixed(1) }) : t("sysProxy.ms", { n: ms });
const minShort = (m: number) => t("sysProxy.minShort", { n: m });
const hourMin = (m: number) =>
  m >= 60 ? t("sysProxy.hourMin", { h: Math.floor(m / 60), m: m % 60 }) : minShort(m);
const orDash = (v: string | number | null | undefined) => (v == null || v === "" ? "-" : v);

function replyText(r: SysProxyDestination) {
  const text = r.sentMsgReply || "-";
  return openReply.value === lineKey(r) || text.length <= REPLY_MAX ? text : `${text.slice(0, REPLY_MAX)}…`;
}
function toggleReply(r: SysProxyDestination) {
  const key = lineKey(r);
  openReply.value = openReply.value === key ? null : key;
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("sysProxy.subtitle") }}</template>
    <template #actions>
      <AutoRefreshControl
        v-model="interval"
        :updated-at="loadedAt"
        :countdown="countdown"
        :loading="loading"
        @refresh="load"
      />
    </template>
  </PageHeader>

  <div class="page-stack">
    <NoticeBox v-if="error" tone="danger">{{ error }}</NoticeBox>

    <section aria-labelledby="sysproxy-gen-title" class="block">
      <h2 id="sysproxy-gen-title" class="block__title">{{ t("sysProxy.generator") }}</h2>
      <div class="gens">
        <article
          v-for="g in generators"
          :key="g.categoryId"
          :class="['gen', g.needAlert ? 'gen--alert' : 'gen--ok']"
        >
          <div class="gen__head">
            <div class="gen__name">
              <span class="gen__dot" aria-hidden="true"></span>
              <div>
                <div class="gen__cat">{{ t("sysProxy.gen", { cat: g.categoryId }) }}</div>
                <div class="gen__app font-mono">{{ g.appName }}</div>
              </div>
            </div>
            <StatusBadge :tone="g.needAlert ? 'danger' : 'success'">
              {{ g.needAlert ? t("sysProxy.genAlert") : t("sysProxy.genRunning") }}
            </StatusBadge>
          </div>
          <dl class="gen__list">
            <div class="gen__full">
              <dt>{{ t("sysProxy.latestBox") }}</dt>
              <dd>
                <router-link v-if="g.mId != null" to="/device/master" class="font-mono mono-link">
                  mId {{ g.mId }}
                </router-link>
                <span v-else>-</span>
                <span v-if="g.serialNo" class="font-mono muted"> · {{ g.serialNo }}</span>
              </dd>
            </div>
            <div>
              <dt>{{ t("sysProxy.latestData") }}</dt>
              <dd class="tabular">{{ orDash(g.maxRecordTime) }}</dd>
            </div>
            <div>
              <dt>{{ t("sysProxy.latestRound") }}</dt>
              <dd class="tabular">{{ orDash(g.processTime) }} · {{ durationMs(g.processMs) }}</dd>
            </div>
            <div>
              <dt>{{ t("sysProxy.sinceNow") }}</dt>
              <dd class="tabular">{{ g.agoMinute == null ? "-" : t("sysProxy.minutes", { n: g.agoMinute }) }}</dd>
            </div>
          </dl>
        </article>
      </div>
    </section>

    <section aria-labelledby="sysproxy-dst-title" class="block">
      <div class="block__head">
        <h2 id="sysproxy-dst-title" class="block__title">
          {{ t("sysProxy.destinations") }}
          <span class="block__summary">
            {{ t("sysProxy.summary", { n: counts.ALL, alert: counts.ALERT, wait: counts.WAIT }) }}
          </span>
        </h2>
        <SegmentedFilter v-model="filter" :options="filterOptions" :label="t('sysProxy.filter')" />
      </div>

      <BaseCard flush>
        <DataTable
          :headers="headers"
          :items="rows"
          :item-value="lineKey"
          :items-per-page="-1"
          :loading="loading"
          :no-data-text="t('sysProxy.noData')"
          :min-width="1100"
          small-headers
        >
          <template #item.proxyCode="{ item }">
            <span class="nowrap">
              <span class="font-mono proxy-code">{{ item.proxyCode }}</span>
              <span class="sub"> {{ item.tmType }} · tmId {{ item.tmId }}</span>
            </span>
          </template>
          <template #item.categoryId="{ value }">
            <StatusBadge shape="tag" class="font-mono">{{ value }}</StatusBadge>
          </template>
          <template #item.mId="{ item }">
            <router-link v-if="item.mId != null" to="/device/master" class="font-mono mono-link nowrap">
              mId {{ item.mId }}
            </router-link>
            <span v-else>-</span>
            <span v-if="item.serialNo" class="sub font-mono block-line nowrap">{{ item.serialNo }}</span>
          </template>
          <template #item.vehicleCount="{ value }">
            <span class="tabular">{{ (value ?? 0).toLocaleString() }}</span>
          </template>
          <template #item.recordTime="{ item }">
            <span class="nowrap tabular">
              {{ orDash(item.recordTime) }}
              <span
                v-if="item.recordDiffM != null"
                :class="['diff', { 'diff--late': item.recordDiffM >= WARN_MIN }]"
              >{{ minShort(item.recordDiffM) }}</span>
            </span>
          </template>
          <template #item.lastSuccessTime="{ item }">
            <span class="nowrap tabular">
              {{ orDash(item.lastSuccessTime) }}
              <span
                v-if="item.successDiffM != null"
                :class="['diff', { 'diff--late': item.successDiffM >= WARN_MIN }]"
              >{{ hourMin(item.successDiffM) }}</span>
            </span>
          </template>
          <template #item.sentMsgReply="{ item }">
            <button
              v-if="(item.sentMsgReply ?? '').length > REPLY_MAX"
              type="button"
              :class="['reply', 'font-mono', { 'reply--open': openReply === lineKey(item) }]"
              :aria-expanded="openReply === lineKey(item)"
              @click="toggleReply(item)"
            >
              {{ replyText(item) }}
            </button>
            <span v-else :class="['reply', 'font-mono', { 'reply--empty': !item.sentMsgReply }]">
              {{ replyText(item) }}
            </span>
          </template>
          <template #item.alertStatus="{ value }">
            <StatusBadge :tone="STATUS_TONE[value as SysProxyAlertStatus] ?? 'neutral'">{{ value }}</StatusBadge>
          </template>
        </DataTable>
      </BaseCard>

      <p class="gw-footnote">{{ t("sysProxy.footnote") }}</p>
    </section>
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.block {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-2);
}
.block__head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.block__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.block__summary {
  font-size: var(--gw-font-size-sm);
  font-weight: 400;
  color: var(--gw-text-3);
}

/* Generator cards */
.gens {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: var(--gw-space-3);
}
.gen {
  --gen-accent: var(--gw-badge-success-fg);
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-3);
  padding: 14px var(--gw-space-4);
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-left: 5px solid var(--gen-accent);
  border-radius: var(--gw-radius-card);
}
.gen--alert {
  --gen-accent: var(--gw-danger);
  border-color: var(--gw-danger-border);
  border-left-color: var(--gen-accent);
}
.gen__head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
}
.gen__name {
  display: flex;
  align-items: center;
  gap: 10px;
}
.gen__dot {
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: var(--gw-radius-pill);
  background: var(--gen-accent);
}
.gen__cat {
  font-size: 17px;
  font-weight: 700;
}
.gen__app {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.gen__list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--gw-space-2) var(--gw-space-3);
  margin: 0;
  font-size: var(--gw-font-size-xs);
}
.gen__list dt {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.gen__list dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.gen__full {
  grid-column: 1 / -1;
}

/* Table cells */
.proxy-code {
  font-weight: 700;
}
.sub {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.block-line {
  display: block;
}
.mono-link {
  font-size: var(--gw-font-size-xs);
}
.muted {
  color: var(--gw-text-3);
}
.nowrap {
  white-space: nowrap;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
.diff {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.diff--late {
  color: var(--gw-danger);
  font-weight: 600;
}
.reply {
  display: block;
  max-width: 340px;
  padding: var(--gw-space-1) 0;
  border: 0;
  background: transparent;
  text-align: left;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
  word-break: break-all;
  white-space: nowrap;
}
button.reply {
  cursor: pointer;
}
.reply--open {
  white-space: normal;
}
.reply--empty {
  color: var(--gw-disabled);
}
</style>
