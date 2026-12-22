<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import SideSheet from "@/components/ui/SideSheet.vue";
import { dateTimeMs } from "./lastStatus";
import { num, str, type GpsItem } from "./gpsHistory";

const props = defineProps<{ row?: GpsItem }>();
const open = defineModel<boolean>({ default: false });

const { t } = useI18n();

const recordNo = computed(() => str(props.row?.record_no));
const subtitle = computed(() =>
  [str(props.row?.serialNumber), str(props.row?.equipmentType)]
    .filter(Boolean)
    .join(" · "),
);
const json = computed(() => JSON.stringify(props.row ?? {}, null, 2));

const lat = computed(() => num(props.row?.lat));
const lon = computed(() => num(props.row?.lon));
const mapsUrl = computed(
  () => `https://www.google.com/maps?q=${lat.value},${lon.value}`,
);
</script>

<template>
  <SideSheet v-model="open">
    <template v-if="row" #title>
      {{ dateTimeMs(str(row.recordTime)) }}<template v-if="recordNo">
        · <span class="font-mono">#{{ recordNo }}</span></template>
    </template>
    <template v-if="row && subtitle" #subtitle>{{ subtitle }}</template>

    <template v-if="row">
      <section>
        <div class="raw-label">{{ t("gpsHistory.raw") }}</div>
        <pre class="raw font-mono">{{ json }}</pre>
      </section>

      <a
        v-if="lat != null && lon != null"
        :href="mapsUrl"
        target="_blank"
        rel="noopener"
        class="link"
      >
        {{ t("gpsHistory.openMap") }} ↗
      </a>
    </template>
  </SideSheet>
</template>

<style scoped>
.raw-label {
  margin-bottom: 6px;
  font-size: var(--gw-font-size-xs);
  font-weight: 600;
}
.raw {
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
.link {
  font-size: var(--gw-font-size-sm);
}
</style>
