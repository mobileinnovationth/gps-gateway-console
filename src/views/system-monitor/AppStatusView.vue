<script setup lang="ts">
import dayjs from "dayjs";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { appStatusApi, type AppGroup, type AppStatusItem, type AppStatusSummary } from "@/api";
import AutoRefreshControl from "@/components/ui/AutoRefreshControl.vue";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SearchInput from "@/components/ui/SearchInput.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatCard from "@/components/ui/StatCard.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useAutoRefresh } from "@/composables/useAutoRefresh";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { agoText, BADGE_TONE, durText, healthTone, statusLabel, type AppTone } from "./appStatus";
import AppStatusSheet from "./AppStatusSheet.vue";

type Filter = "ALL" | AppTone;

const GROUPS: AppGroup[] = ["service", "job"];
const FILTERS: Filter[] = ["ALL", "bad", "warn", "ok", "off"];

const { t } = useI18n();
const { loading, error, run } = useLoader();
const heading = usePageHeading();

const apps = ref<AppStatusItem[]>([]);
const summary = ref<AppStatusSummary>();
const loadedAt = ref("");
/** When the last answer came, to age agoSec between loads */
const loadedMs = ref(0);
const filter = ref<Filter>("ALL");
const q = ref("");

async function load() {
  reset();
  const res = await run(appStatusApi.list);
  if (!res) return;
  apps.value = res.apps ?? [];
  summary.value = res.summary;
  loadedMs.value = Date.now();
  loadedAt.value = dayjs().format("HH:mm:ss");
}

// Design: every 15 s; the shared select offers 30 s as its shortest choice
const { interval, countdown, now, reset } = useAutoRefresh(load, { loading, interval: 30 });
onMounted(load);

/** "x ago", kept fresh between loads */
function ago(a: AppStatusItem) {
  if (a.agoSec == null) return "-";
  return agoText(a.agoSec + Math.max(0, now.value - loadedMs.value) / 1000);
}

// Counts come from the API summary; worked out here when it doesn't send one
const counts = computed<Record<Filter, number>>(() => {
  const by = (tone: AppTone) => apps.value.filter((a) => healthTone(a) === tone).length;
  const s = summary.value;
  return {
    ALL: s?.total ?? apps.value.length,
    ok: s?.ok ?? by("ok"),
    warn: s?.stale ?? by("warn"),
    bad: s?.error ?? by("bad"),
    off: s?.off ?? by("off"),
  };
});

const stats = computed(() =>
  (["ok", "warn", "bad", "off"] as AppTone[]).map((key) => {
    const value = counts.value[key];
    const tone =
      key === "ok" ? "success" : key === "warn" && value ? "warning" : key === "bad" && value ? "danger" : "default";
    return { key, label: t(`appStatus.stat.${key}`), sub: t(`appStatus.stat.${key}Sub`), value, tone } as const;
  }),
);

const filterOptions = computed(() =>
  FILTERS.map((value) => ({ value, label: t(`appStatus.filter.${value}`), count: counts.value[value] })),
);

const groups = computed(() => {
  const query = (q.value ?? "").trim().toLowerCase();
  const shown = apps.value.filter(
    (a) =>
      (filter.value === "ALL" || healthTone(a) === filter.value) &&
      (!query || a.appId.toLowerCase().includes(query) || a.appName.toLowerCase().includes(query)),
  );
  return GROUPS.map((key) => ({ key, rows: shown.filter((a) => a.group === key) })).filter((g) => g.rows.length);
});

// Detail sheet, kept by appId so an auto refresh updates it
const sheet = ref(false);
const selectedId = ref("");
const selected = computed(() => apps.value.find((a) => a.appId === selectedId.value));
const selectedJobs = computed(() => apps.value.filter((a) => a.parentAppId === selectedId.value && a.job));
function openApp(a: AppStatusItem) {
  selectedId.value = a.appId;
  sheet.value = true;
}
</script>

<template>
  <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
    <template #description>{{ t("appStatus.subtitle") }}</template>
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
    <div class="stats">
      <StatCard
        v-for="s in stats"
        :key="s.key"
        :label="s.label"
        :value="s.value"
        :sub="s.sub"
        :tone="s.tone"
        :class="{ 'stat--off': s.key === 'off' }"
        large
      />
    </div>

    <div class="toolbar">
      <SegmentedFilter v-model="filter" :options="filterOptions" :label="t('appStatus.filterLabel')" />
      <SearchInput
        v-model="q"
        :label="t('appStatus.search')"
        :placeholder="t('appStatus.searchPlaceholder')"
        class="toolbar__search"
      />
    </div>

    <NoticeBox v-if="error" tone="danger">{{ error }}</NoticeBox>

    <BaseCard :label="t('appStatus.listLabel')" flush class="apps-card">
      <v-progress-linear v-if="loading" indeterminate color="primary" height="2" class="loading-bar" />
      <div class="table-wrap">
        <table class="apps">
          <thead>
            <tr>
              <th>{{ t("appStatus.col.app") }}</th>
              <th>{{ t("appStatus.col.status") }}</th>
              <th>{{ t("appStatus.col.lastRun") }}</th>
              <th>{{ t("appStatus.col.duration") }}</th>
              <th>{{ t("appStatus.col.start") }}</th>
              <th>{{ t("appStatus.col.version") }}</th>
              <th><span class="d-sr-only">{{ t("appStatus.detail") }}</span></th>
            </tr>
          </thead>
          <tbody v-if="!groups.length">
            <tr>
              <td colspan="7" class="apps__empty">
                {{ loading && !apps.length ? t("common.loading") : t("appStatus.noMatch") }}
              </td>
            </tr>
          </tbody>
          <tbody v-for="g in groups" :key="g.key">
            <tr>
              <th colspan="7" scope="colgroup" class="apps__group">
                {{ t(`appStatus.group.${g.key}`) }}
                <span class="apps__group-note">· {{ t(`appStatus.group.${g.key}Note`) }}</span>
              </th>
            </tr>
            <tr v-for="a in g.rows" :key="a.appId" :class="{ 'is-selected': sheet && a.appId === selectedId }">
              <td>
                <div :class="['apps__name', { 'is-child': a.parentAppId }]">
                  <span v-if="a.parentAppId" aria-hidden="true">└ </span>{{ a.appName }}
                </div>
                <div :class="['apps__id', 'font-mono', { 'is-child': a.parentAppId }]">
                  {{ a.parentAppId ? t("appStatus.jobIn", { id: a.appId, parent: a.parentAppId }) : a.appId }}
                </div>
              </td>
              <td>
                <StatusBadge :tone="BADGE_TONE[healthTone(a)]">{{ statusLabel(a) }}</StatusBadge>
              </td>
              <td class="nowrap">
                <span :class="{ 'is-stale': healthTone(a) === 'warn' }">{{ ago(a) }}</span>
                <div class="apps__sub">
                  {{ a.expectedSec ? t("appStatus.expect", { time: durText(a.expectedSec) }) : t("appStatus.noExpect") }}
                </div>
              </td>
              <td class="nowrap tabular">{{ durText(a.durationSec) }}</td>
              <td class="nowrap apps__start">{{ a.startTime ?? "-" }}</td>
              <td class="font-mono apps__ver">{{ a.version }}</td>
              <td class="apps__action">
                <BaseButton
                  size="xs"
                  :aria-label="t('appStatus.detailOf', { name: a.appName })"
                  @click="openApp(a)"
                >
                  {{ t("appStatus.detail") }}
                </BaseButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </BaseCard>

    <p class="gw-footnote">
      <i18n-t keypath="appStatus.footnote" scope="global">
        <template #key><span class="font-mono">app_config.monitor.expectedsec</span></template>
      </i18n-t>
    </p>

    <AppStatusSheet v-model="sheet" :app="selected" :jobs="selectedJobs" :ago="selected ? ago(selected) : '-'" />
  </div>
</template>

<style scoped>
.page-stack {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-4);
}
.stats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--gw-space-3);
}
/* MAINTENANCE / legacy: grey number (StatCard has no such tone) */
.stat--off :deep(.gw-stat__value) {
  color: var(--gw-text-2);
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.toolbar__search {
  flex: 0 1 280px;
  min-width: 200px;
}
.apps-card {
  position: relative;
}
.loading-bar {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
}
.table-wrap {
  overflow-x: auto;
}
.apps {
  width: 100%;
  min-width: 920px;
  border-collapse: collapse;
  font-size: var(--gw-font-size-sm);
}
.apps th,
.apps td {
  padding: 10px var(--gw-space-3);
  vertical-align: middle;
}
.apps thead th {
  border-bottom: 1px solid var(--gw-border);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  color: var(--gw-text-3);
  text-align: left;
  white-space: nowrap;
}
.apps td {
  border-bottom: 1px solid var(--gw-border-row);
}
.apps tbody:last-child tr:last-child td {
  border-bottom: 0;
}
.apps .apps__group {
  border-bottom: 1px solid var(--gw-border);
  background: var(--gw-surface-muted);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--gw-text-3);
  text-align: left;
}
.apps__group-note {
  font-weight: 400;
}
.apps tr.is-selected td {
  background: var(--gw-selected-row);
}
.apps__name {
  font-weight: 600;
}
.apps__id {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.is-child {
  padding-left: 18px;
}
.apps__sub {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.is-stale {
  font-weight: 600;
  color: var(--gw-badge-warning-fg);
}
.apps__start {
  color: var(--gw-text-2);
}
.apps__ver {
  font-size: var(--gw-font-size-xs);
}
.apps__action {
  text-align: right;
}
.apps__empty {
  padding: var(--gw-space-6) var(--gw-space-3);
  text-align: center;
  color: var(--gw-text-3);
}
.nowrap {
  white-space: nowrap;
}
.tabular {
  font-variant-numeric: tabular-nums;
}
</style>
