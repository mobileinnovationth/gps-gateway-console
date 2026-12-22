<script setup lang="ts">
import dayjs from "dayjs";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { deviceApi, type DeviceTransMonitorResponse } from "@/api";
import AutoRefreshControl from "@/components/ui/AutoRefreshControl.vue";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseCard from "@/components/ui/BaseCard.vue";
import FormField from "@/components/ui/FormField.vue";
import NoticeBox from "@/components/ui/NoticeBox.vue";
import PageHeader from "@/components/ui/PageHeader.vue";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { useAutoRefresh } from "@/composables/useAutoRefresh";
import { useLoader } from "@/composables/useLoader";
import { usePageHeading } from "@/composables/usePageHeading";
import { agoText, dateTimeMs, durationLong } from "./lastStatus";
import {
  LINE_TONE,
  lineState,
  ONLINE_SEC,
  parseDrive,
  parseSerials,
  SWIPE_IN,
  SWIPE_OUT,
} from "./transmission";

const MAX_SERIALS = 10;

const { t } = useI18n();
const heading = usePageHeading();
const { loading, error, run } = useLoader();
const route = useRoute();

// ---- Serial input: free text → chips (max 10, trimmed, duplicates dropped)
const input = ref("");
const serials = computed(() => parseSerials(input.value));
const over = computed(() => serials.value.length > MAX_SERIALS);
const canSearch = computed(
  () => serials.value.length > 0 && !over.value && !loading.value,
);
function removeSerial(s: string) {
  input.value = serials.value.filter((x) => x !== s).join("\n");
}

// ---- Check: the serials are frozen on search; auto refresh and "check again" reuse them
const checked = ref<string[]>([]);
const results = ref<DeviceTransMonitorResponse[]>([]);
const checkedAt = ref("");

async function check(list = serials.value) {
  if (!list.length) {
    error.value = t("monitoring.selectDevices");
    return;
  }
  if (loading.value) return;
  const res = await run(() => deviceApi.transmission(list));
  // An error keeps the previous results
  if (!res) return;
  checked.value = list;
  results.value = res.devices ?? [];
  checkedAt.value = dayjs().format("HH:mm:ss");
  reset();
}
const recheck = () => checked.value.length && check(checked.value);

// ---- Auto refresh: default 1 min, only once something has been checked · paused while the
// page is not in use or a request is running (useAutoRefresh)
const { interval, countdown, now, reset } = useAutoRefresh(recheck, {
  loading,
  enabled: () => checked.value.length > 0,
  interval: 60,
});

// ---- Cards
/** Seconds from `v` to now; null when empty / invalid */
const since = (v: string | null | undefined) => {
  if (!v) return null;
  const d = dayjs(v);
  return d.isValid() ? Math.max(0, (now.value - d.valueOf()) / 1000) : null;
};
const ago = (v: string | null | undefined) => {
  const s = since(v);
  return s == null ? "" : agoText(s);
};

function driveText(txt: string | null) {
  const x = parseDrive(txt);
  if (!x) return "—";
  if (!x.name && !x.id && !x.lic) return x.raw;
  return [
    x.name,
    x.id && t("transmission.drive.card", { v: x.id }),
    x.exp && t("transmission.drive.exp", { v: x.exp }),
    x.lic && t("transmission.drive.lic", { v: x.lic }),
  ]
    .filter(Boolean)
    .join(" · ");
}
function swipeText(type: number | null, time: string | null) {
  const at = time ? dateTimeMs(time) : "—";
  if (type === SWIPE_IN) return `${t("transmission.swipe.in")} · ${at}`;
  if (type === SWIPE_OUT) return `${t("transmission.swipe.out")} · ${at}`;
  return time
    ? t("transmission.swipe.clearedAt", { at })
    : t("transmission.swipe.none");
}

const cards = computed(() =>
  results.value.slice(0, MAX_SERIALS).map((d) => {
    if (!d.found) return { d, found: false as const };
    const age = since(d.recordTime);
    const online = age != null && age <= ONLINE_SEC;
    const lines = (d.proxy ?? []).map((p) => ({ p, ...lineState(p) }));
    const ok = lines.filter((l) => l.status === "SENT").length;
    const bad = lines.filter((l) => l.status === "LAG" || l.status === "FAIL").length;
    const warn = lines.filter((l) => l.status === "WAIT").length;
    const sum: { label: string; tone: BadgeTone }[] = [
      {
        label: online
          ? "Online"
          : `Offline · ${age == null ? "—" : durationLong(age)}`,
        tone: online ? "success" : "danger",
      },
    ];
    if (lines.length)
      sum.push({
        label: t("transmission.allSent", { n: ok, total: lines.length }),
        tone: ok === lines.length ? "success" : "neutral",
      });
    if (bad + warn)
      sum.push({
        label: t("transmission.problems", { n: bad + warn }),
        tone: bad ? "danger" : "warning",
      });
    const info = [
      {
        k: t("transmission.info.recordTime"),
        v: d.recordTime
          ? `${dateTimeMs(d.recordTime)}${age != null ? ` · ${agoText(age)}` : ""}`
          : "—",
      },
      {
        k: t("transmission.info.engineOff"),
        v: d.engineOffTime
          ? dateTimeMs(d.engineOffTime)
          : t("transmission.info.engineOn"),
      },
      { k: t("transmission.info.swipe"), v: swipeText(d.swipeType, d.swipeTime) },
      { k: t("transmission.info.driver"), v: driveText(d.driveInfo) },
    ];
    const sub = [
      [d.plateNo, d.provinceName].filter(Boolean).join(" "),
      d.GPSModelName,
    ]
      .filter(Boolean)
      .join(" · ");
    return { d, found: true as const, sum, info, lines, sub };
  }),
);
const foundCount = computed(() => cards.value.filter((c) => c.found).length);

// ?serial=... (e.g. from Device Last Status) fills that device and checks it.
// Watched, not read once, because the page is kept alive between visits.
watch(
  () => route.query.serial,
  (serial) => {
    if (typeof serial !== "string" || !serial) return;
    input.value = serial;
    check([serial]);
  },
  { immediate: true },
);
</script>

<template>
  <div class="d-flex flex-column ga-4">
    <PageHeader :breadcrumb="heading.breadcrumb.value" :title="heading.title.value">
      <template #description>{{ t("transmission.subtitle") }}</template>
      <template #actions>
        <AutoRefreshControl
          v-model="interval"
          :updated-at="checkedAt || undefined"
          :countdown="checked.length ? countdown : undefined"
          :loading="loading && !!checked.length"
          :disabled="!checked.length"
          @refresh="recheck"
        />
      </template>
    </PageHeader>

    <BaseCard :label="t('common.search')" class="tx-search">
      <FormField :label="t('transmission.inputLabel', { max: MAX_SERIALS })">
        <v-textarea
          v-model="input"
          rows="3"
          auto-grow
          variant="outlined"
          density="compact"
          hide-details
          :placeholder="t('transmission.placeholder')"
          :error="over"
          class="gw-field tx-input"
        />
      </FormField>

      <div class="tx-chips">
        <span
          v-for="(s, i) in serials"
          :key="s"
          :class="['tx-chip', { 'tx-chip--over': i >= MAX_SERIALS }]"
        >
          {{ s }}
          <button
            type="button"
            class="tx-chip__remove"
            :aria-label="t('transmission.remove')"
            @click="removeSerial(s)"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </span>
        <span :class="['tx-count', { 'tx-count--over': over }]" aria-live="polite">
          {{ serials.length }} / {{ MAX_SERIALS
          }}<template v-if="over"> · {{ t("transmission.over") }}</template>
        </span>
      </div>

      <div class="tx-actions">
        <BaseButton
          variant="primary"
          :disabled="!canSearch"
          :loading="loading && !checked.length"
          @click="check()"
        >
          {{ t("transmission.check") }}
        </BaseButton>
        <BaseButton variant="secondary" class="tx-clear" @click="input = ''">
          {{ t("transmission.clear") }}
        </BaseButton>
        <span class="tx-hint">{{ t("transmission.hint") }}</span>
      </div>
    </BaseCard>

    <NoticeBox v-if="error" tone="danger">{{ error }}</NoticeBox>

    <template v-if="checked.length">
      <div class="tx-result">
        <div class="tx-result__text">
          {{ t("transmission.result") }}
          <strong>{{ cards.length }}</strong> {{ t("transmission.boxes") }}
          <span class="tx-muted">
            ·
            {{
              t("transmission.foundSummary", {
                found: foundCount,
                notFound: cards.length - foundCount,
                at: checkedAt,
              })
            }}
          </span>
        </div>
        <BaseButton variant="secondary" size="xs" :loading="loading" @click="recheck">
          {{ t("transmission.recheck") }}
        </BaseButton>
      </div>

      <BaseCard v-for="c in cards" :key="c.d.serialNo" :label="c.d.serialNo" flush>
        <div :class="['tx-head', { 'tx-head--missing': !c.found }]">
          <div>
            <div class="tx-head__title">
              <span class="tx-serial">{{ c.d.serialNo }}</span>
              <StatusBadge
                :tone="c.found ? 'primary' : 'neutral'"
                :class="{ 'font-mono': c.found }"
              >
                {{ c.found ? `mId ${c.d.mId}` : t("transmission.notFound") }}
              </StatusBadge>
            </div>
            <div class="tx-head__sub">{{ c.found ? c.sub : "found = false" }}</div>
          </div>
          <div v-if="c.found" class="tx-head__sum">
            <StatusBadge v-for="x in c.sum" :key="x.label" :tone="x.tone">
              {{ x.label }}
            </StatusBadge>
          </div>
        </div>

        <template v-if="c.found">
          <dl class="tx-info">
            <div v-for="x in c.info" :key="x.k">
              <dt>{{ x.k }}</dt>
              <dd>{{ x.v }}</dd>
            </div>
          </dl>

          <div v-if="c.lines.length" class="tx-table-wrap">
            <table class="tx-table">
              <thead>
                <tr>
                  <th>{{ t("transmission.col.destination") }}</th>
                  <th>{{ t("transmission.col.recordTime") }}</th>
                  <th>{{ t("transmission.col.sentTime") }}</th>
                  <th>{{ t("transmission.col.lag") }}</th>
                  <th>{{ t("transmission.col.status") }}</th>
                  <th>{{ t("transmission.col.reply") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="l in c.lines" :key="l.p.tmId">
                  <td class="tx-nowrap">
                    <span class="tx-mono">{{ l.p.proxyCode }} #{{ l.p.tmId }}</span>
                    <div class="tx-small">
                      {{ [l.p.proxyName, l.type].filter(Boolean).join(" · ") }}
                    </div>
                  </td>
                  <td class="tx-nowrap tx-mono">
                    {{ l.p.recordTime ? dateTimeMs(l.p.recordTime) : "—" }}
                  </td>
                  <td class="tx-nowrap tx-mono">
                    {{ l.p.sentTime ? dateTimeMs(l.p.sentTime) : "—" }}
                    <div class="tx-small">{{ ago(l.p.sentTime) }}</div>
                  </td>
                  <td class="tx-nowrap">
                    <span v-if="!l.isLocation" class="tx-lag">{{
                      t("transmission.lag.event")
                    }}</span>
                    <span v-else-if="l.lag == null" class="tx-lag">—</span>
                    <span v-else-if="!l.lag" class="tx-lag tx-lag--none">{{
                      t("transmission.lag.none")
                    }}</span>
                    <StatusBadge v-else :tone="l.status === 'LAG' ? 'danger' : 'warning'">
                      {{ durationLong(l.lag) }}
                    </StatusBadge>
                  </td>
                  <td class="tx-nowrap">
                    <StatusBadge :tone="LINE_TONE[l.status]">
                      {{ t(`transmission.status.${l.status}`) }}
                    </StatusBadge>
                  </td>
                  <td class="tx-reply">{{ l.p.sentMsgReply || "—" }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="tx-message">
            {{ t("transmission.noProxy") }} ·
            <router-link to="/proxy/assign-destination">{{
              t("transmission.toAssign")
            }}</router-link>
          </div>
        </template>
        <div v-else class="tx-message">
          {{ t("transmission.notFoundHint") }}
          <router-link to="/device/master">{{ t("transmission.toMaster") }}</router-link>
        </div>
      </BaseCard>
    </template>

    <p class="gw-footnote tx-footnote">{{ t("transmission.footnote") }}</p>
  </div>
</template>

<style scoped>
/* Search */
.tx-search {
  display: flex;
  flex-direction: column;
  gap: var(--gw-space-3);
}
.tx-input :deep(.v-field__input) {
  padding: 10px var(--gw-space-3);
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-sm);
}
.tx-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.tx-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 4px 2px 10px;
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-badge-primary-fg);
  background: var(--gw-badge-primary-bg);
  border-radius: var(--gw-radius-pill);
}
.tx-chip--over {
  color: var(--gw-danger);
  background: var(--gw-danger-soft);
}
.tx-chip__remove {
  width: 22px;
  height: 22px;
  margin-left: 6px;
  color: inherit;
  background: transparent;
  border: 0;
  border-radius: var(--gw-radius-pill);
  cursor: pointer;
}
.tx-chip__remove:hover {
  background: var(--gw-surface);
}
.tx-chip__remove:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 1px;
}
.tx-count {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.tx-count--over {
  color: var(--gw-danger);
  font-weight: 600;
}
.tx-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-3);
}
.tx-actions .tx-clear {
  font-size: var(--gw-font-size-xs);
}
.tx-hint {
  flex: 1 1 240px;
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
  overflow-wrap: anywhere;
}

/* Result line */
.tx-result {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
}
.tx-result__text {
  font-size: var(--gw-font-size-sm);
}
.tx-muted {
  color: var(--gw-text-3);
}

/* Device card */
.tx-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--gw-space-3);
  padding: 14px var(--gw-space-4);
  background: var(--gw-surface);
  border-bottom: 1px solid var(--gw-border);
}
.tx-head--missing {
  background: var(--gw-surface-muted);
}
.tx-head__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
}
.tx-serial {
  font-family: var(--gw-font-mono);
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.tx-head__sub {
  margin-top: 2px;
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.tx-head__sum {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tx-info {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--gw-space-2) var(--gw-space-4);
  margin: 0;
  padding: var(--gw-space-3) var(--gw-space-4);
  font-size: var(--gw-font-size-sm);
  border-bottom: 1px solid var(--gw-border-row);
}
.tx-info dt {
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.tx-info dd {
  margin: 0;
  word-break: break-all;
}

/* Per-destination table */
.tx-table-wrap {
  overflow-x: auto;
}
.tx-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--gw-font-size-sm);
}
.tx-table th {
  padding: 10px var(--gw-space-3);
  font-size: var(--gw-font-size-2xs);
  font-weight: 600;
  color: var(--gw-text-3);
  text-align: left;
  white-space: nowrap;
  background: var(--gw-surface-muted);
  border-bottom: 1px solid var(--gw-border);
}
.tx-table td {
  padding: 10px var(--gw-space-3);
  vertical-align: top;
  border-bottom: 1px solid var(--gw-border-row);
}
.tx-table tbody tr:last-child td {
  border-bottom: 0;
}
.tx-nowrap {
  white-space: nowrap;
}
.tx-mono {
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-xs);
}
.tx-small {
  font-family: var(--gw-font-sans);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
.tx-lag {
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-3);
}
.tx-lag--none {
  color: var(--gw-badge-success-fg);
}
.tx-reply {
  max-width: 260px;
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-2);
  word-break: break-all;
}
.tx-message {
  padding: var(--gw-space-4);
  font-size: var(--gw-font-size-sm);
  color: var(--gw-text-2);
}
.tx-message a {
  color: var(--gw-primary);
}
.tx-message a:hover {
  color: var(--gw-primary-hover);
}
.tx-footnote {
  font-size: var(--gw-font-size-2xs);
}
</style>
