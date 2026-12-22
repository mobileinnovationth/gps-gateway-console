<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { destinationApi, type DestinationInfoResponse, type Models } from "@/api";
import BaseCard from "@/components/ui/BaseCard.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import SearchInput from "@/components/ui/SearchInput.vue";
import SegmentedFilter from "@/components/ui/SegmentedFilter.vue";
import StatCard from "@/components/ui/StatCard.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";

type View = "proxy" | "matrix";
type RegisterType = "ALL" | "API" | "ASSIGN";

const { t } = useI18n();
const heading = usePageHeading();
const items = ref<DestinationInfoResponse[]>([]);
const { loading, error, run } = useLoader();

const view = ref<View>("proxy");
const type = ref<RegisterType>("ALL");
const q = ref("");

const viewOptions = computed(() => [
  { value: "proxy" as const, label: t("proxySupport.byProxy") },
  { value: "matrix" as const, label: t("proxySupport.byMatrix") },
]);
const typeOptions = computed(() => [
  { value: "ALL" as const, label: t("master.filter.all") },
  { value: "API" as const, label: "API" },
  { value: "ASSIGN" as const, label: "ASSIGN" },
]);

async function load() {
  items.value = (await run(destinationApi.info)) ?? [];
}

onMounted(load);

const query = computed(() => (q.value ?? "").trim().toUpperCase());

function hitModel(m: Models) {
  return (
    !query.value ||
    m.name.toUpperCase().includes(query.value) ||
    m.categoryId.toUpperCase().includes(query.value)
  );
}

// Proxies matching the type filter and search (proxy code or any model)
const list = computed(() =>
  items.value.filter((p) => {
    if (type.value !== "ALL" && p.registerType !== type.value) return false;
    if (!query.value) return true;
    return p.proxyCode.toUpperCase().includes(query.value) || (p.models ?? []).some(hitModel);
  }),
);

const stats = computed(() => {
  const api = items.value.filter((p) => p.registerType === "API").length;
  const empty = items.value.filter((p) => !p.models?.length);
  return [
    { label: t("proxySupport.stat.total"), value: items.value.length, sub: t("proxySupport.stat.totalSub"), tone: "default" as const },
    { label: "API", value: api, sub: t("proxySupport.stat.apiSub"), tone: "primary" as const },
    { label: "ASSIGN", value: items.value.length - api, sub: t("proxySupport.stat.assignSub"), tone: "success" as const },
    {
      label: t("proxySupport.stat.noModels"),
      value: empty.length,
      sub: empty.length ? empty.map((p) => p.proxyCode).join(", ") : t("proxySupport.stat.allBound"),
      tone: empty.length ? ("warning" as const) : ("default" as const),
    },
  ];
});

const typeTone = (rt: string) => (rt === "API" ? "primary" : "success");

function howText(p: DestinationInfoResponse) {
  if (p.registerType !== "API") return t("proxySupport.how.assign");
  return p.canRemove ? t("proxySupport.how.apiRemove") : t("proxySupport.how.apiNoRemove");
}

// Matrix rows: every distinct model, unless the search targets models only
const allModels = computed(() => {
  const map = new Map<number, Models>();
  items.value.forEach((p) => (p.models ?? []).forEach((m) => map.set(m.gpsModelCode, m)));
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
});
const matrixRows = computed(() => {
  const proxyHit = list.value.some((p) => p.proxyCode.toUpperCase().includes(query.value));
  const models = !query.value || proxyHit ? allModels.value : allModels.value.filter(hitModel);
  return models.map((m) => {
    const cells = list.value.map((p) => ({
      code: p.proxyCode,
      ok: (p.models ?? []).some((x) => x.gpsModelCode === m.gpsModelCode),
    }));
    return { ...m, cells, total: cells.filter((c) => c.ok).length };
  });
});
</script>

<template>
  <div class="d-flex flex-column ga-4">
    <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
      <template #description>{{ t("proxySupport.subtitle") }}</template>
    </PageHeader>

    <div class="ps-stats">
      <StatCard
        v-for="s in stats"
        :key="s.label"
        :label="s.label"
        :value="s.value"
        :sub="s.sub"
        :tone="s.tone"
        large
      />
    </div>

    <div class="ps-toolbar">
      <div class="ps-toolbar__filters">
        <SegmentedFilter v-model="view" :options="viewOptions" :label="t('proxySupport.view')" tabs />
        <SegmentedFilter v-model="type" :options="typeOptions" :label="t('proxySupport.typeGroup')" />
      </div>
      <SearchInput
        v-model="q"
        :label="t('common.search')"
        :placeholder="t('proxySupport.search')"
        class="ps-search"
      />
    </div>

    <v-alert v-if="error" type="error" variant="tonal" density="compact">{{ error }}</v-alert>
    <v-progress-linear v-if="loading" indeterminate color="primary" />

    <template v-if="list.length">
      <!-- Cards: one per proxy -->
      <div v-if="view === 'proxy'" class="ps-cards">
        <article
          v-for="p in list"
          :key="p.proxyCode"
          :class="['ps-card', { 'ps-card--empty': !p.models?.length }]"
        >
          <div class="ps-card__head">
            <div>
              <h2 class="ps-card__code">{{ p.proxyCode }}</h2>
              <div class="ps-card__meta">
                {{ t("proxySupport.summary", { lines: p.sendLines, count: p.modelCount }) }}
              </div>
            </div>
            <div class="ps-card__badges">
              <StatusBadge :tone="typeTone(p.registerType)">{{ p.registerType }}</StatusBadge>
              <StatusBadge v-if="p.canRemove">{{ t("proxySupport.removeApi") }}</StatusBadge>
            </div>
          </div>

          <ul v-if="p.models?.length" class="ps-models">
            <li
              v-for="m in p.models"
              :key="m.gpsModelCode"
              v-tooltip="`${m.gpsModelCode}`"
              :class="['ps-model', { 'ps-model--hit': query && hitModel(m) }]"
            >
              {{ m.name }} <span class="ps-model__cat">{{ m.categoryId }}</span>
            </li>
          </ul>
          <div v-else class="ps-card__warn">{{ t("proxySupport.noModels") }}</div>

          <div class="ps-card__how">{{ howText(p) }}</div>
        </article>
      </div>

      <!-- Matrix: GPS model × proxy -->
      <template v-else>
        <BaseCard :label="t('proxySupport.matrixLabel')" flush class="ps-matrix-wrap">
          <table class="ps-matrix">
            <thead>
              <tr>
                <th class="ps-matrix__sticky">{{ t("col.gpsModel") }}</th>
                <th v-for="p in list" :key="p.proxyCode" class="ps-matrix__center font-mono">
                  {{ p.proxyCode }}
                  <div :class="['ps-matrix__type', `ps-matrix__type--${typeTone(p.registerType)}`]">
                    {{ p.registerType }}
                  </div>
                </th>
                <th class="ps-matrix__center">{{ t("proxySupport.total") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in matrixRows" :key="r.gpsModelCode">
                <td class="ps-matrix__sticky">
                  <span class="ps-matrix__name">{{ r.name }}</span>
                  <span class="ps-matrix__code">{{ r.categoryId }} · {{ r.gpsModelCode }}</span>
                </td>
                <td
                  v-for="c in r.cells"
                  :key="c.code"
                  :class="['ps-matrix__cell', c.ok ? 'ps-matrix__cell--ok' : 'ps-matrix__cell--no']"
                >
                  <span class="d-sr-only">
                    {{ c.code }} {{ c.ok ? t("proxySupport.supported") : t("proxySupport.notSupported") }}
                  </span>
                  <span aria-hidden="true">{{ c.ok ? "✓" : "–" }}</span>
                </td>
                <td class="ps-matrix__center ps-matrix__total">{{ r.total }}/{{ list.length }}</td>
              </tr>
            </tbody>
          </table>
        </BaseCard>
        <p class="ps-legend">{{ t("proxySupport.legend") }}</p>
      </template>
    </template>

    <BaseCard v-else-if="!loading" class="ps-empty">
      {{ query ? t("proxySupport.noResult", { q }) : t("proxySupport.noData") }}
    </BaseCard>
  </div>
</template>

<style scoped>
.ps-stats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: var(--gw-space-3);
}
.ps-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}
.ps-toolbar__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.ps-search {
  flex: 0 1 300px;
  min-width: 220px;
}

/* Proxy cards */
.ps-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: var(--gw-space-3);
}
.ps-card {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-3);
  padding: var(--gw-space-4);
  background: var(--gw-surface);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-card);
}
.ps-card--empty {
  border-color: var(--gw-warning-border-strong);
}
.ps-card__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--gw-space-2);
}
.ps-card__code {
  margin: 0;
  font-family: var(--gw-font-mono);
  font-size: 18px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.ps-card__meta {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.ps-card__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: flex-end;
}
.ps-models {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.ps-model {
  padding: 4px 10px;
  font-size: var(--gw-font-size-xs);
  background: var(--gw-surface-muted);
  border: 1px solid var(--gw-border);
  border-radius: var(--gw-radius-control);
}
.ps-model--hit {
  background: var(--gw-selected-row);
  border-color: var(--gw-primary);
}
.ps-model__cat {
  font-family: var(--gw-font-mono);
  font-size: 11px;
  color: var(--gw-text-3);
}
.ps-card__warn {
  padding: 8px 10px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-badge-warning-fg);
  background: var(--gw-badge-warning-bg);
  border-radius: var(--gw-radius-control);
}
.ps-card__how {
  padding-top: var(--gw-space-2);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
  border-top: 1px solid var(--gw-border-row);
}

/* Matrix */
.ps-matrix-wrap {
  overflow-x: auto;
}
.ps-matrix {
  min-width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: var(--gw-font-size-sm);
}
.ps-matrix th {
  padding: 10px 12px;
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  color: var(--gw-text-3);
  text-align: left;
  white-space: nowrap;
  background: var(--gw-surface);
  border-bottom: 1px solid var(--gw-border);
}
.ps-matrix td {
  padding: 10px 12px;
  vertical-align: middle;
  border-bottom: 1px solid var(--gw-border-row);
}
.ps-matrix tbody tr:last-child td {
  border-bottom: 0;
}
.ps-matrix th.ps-matrix__center,
.ps-matrix__center {
  text-align: center;
}
.ps-matrix__sticky {
  position: sticky;
  left: 0;
  z-index: 1;
  min-width: 200px;
  background: var(--gw-surface);
}
.ps-matrix__type {
  font-family: var(--gw-font-sans);
  font-size: 10px;
  font-weight: 600;
}
.ps-matrix__type--primary {
  color: var(--gw-primary);
}
.ps-matrix__type--success {
  color: var(--gw-badge-success-fg);
}
.ps-matrix__name {
  font-weight: 600;
}
.ps-matrix__code {
  margin-left: 4px;
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.ps-matrix__cell {
  font-weight: 600;
  text-align: center;
}
.ps-matrix__cell--ok {
  color: var(--gw-badge-success-fg);
  background: var(--gw-success-surface);
}
.ps-matrix__cell--no {
  color: var(--gw-input-border);
}
.ps-matrix__total {
  color: var(--gw-text-2);
  font-variant-numeric: tabular-nums;
}
.ps-legend {
  margin: 0;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.ps-empty {
  padding: 32px;
  text-align: center;
  color: var(--gw-text-2);
}
</style>
