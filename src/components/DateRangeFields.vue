<script setup lang="ts">
import dayjs from "dayjs";
import { computed, watch } from "vue";
import { VCol } from "vuetify/components";
import { useI18n } from "vue-i18n";
import DateTimePicker from "@/components/DateTimePicker.vue";
import { INPUT_DISPLAY_FORMAT, toInputDate } from "@/utils/format";

const from = defineModel<string>("from", { required: true });
const to = defineModel<string>("to", { required: true });
const props = defineProps<{
  min?: string;
  max?: string;
  maxHours?: number;
  /** Design layout: labels above the fields, and no v-col (the parent places the two fields) */
  stacked?: boolean;
}>();
const colIs = computed(() => (props.stacked ? "div" : VCol));
const colAttrs = computed(() => (props.stacked ? {} : { cols: 12, sm: 6, md: 3, lg: 2 }));

// "To" may not go past from + maxHours (or the overall max, whichever is earlier)
const toMax = computed(() => {
  if (!props.maxHours) return props.max;
  const limit = dayjs(from.value).add(props.maxHours, "hour");
  return props.max && dayjs(props.max).isBefore(limit)
    ? props.max
    : toInputDate(limit);
});

// Recommendations under the fields: the allowed bounds of each input
const { t } = useI18n();
const fmt = (v: string) => dayjs(v).format(INPUT_DISPLAY_FORMAT);
const fromHint = computed(() =>
  props.min ? t("common.fromHint", { date: fmt(props.min) }) : undefined,
);
const toHint = computed(() => {
  if (!toMax.value) return undefined;
  return props.maxHours
    ? t("common.toHintHours", { date: fmt(toMax.value), hours: props.maxHours })
    : t("common.toHint", { date: fmt(toMax.value) });
});

// Picking "From" sets "To" to the end of that same day (23:59), kept inside
// the allowed window. Done on the picker event, not a watch, so quick ranges
// that set both dates in code keep their own "To".
function pickFrom(f: string) {
  from.value = f;
  let end = dayjs(f).endOf("day").second(0);
  if (toMax.value && end.isAfter(dayjs(toMax.value))) end = dayjs(toMax.value);
  to.value = toInputDate(end);
}

// Moving "From" pulls "To" back inside the allowed window
watch(from, (f) => {
  if (dayjs(to.value).isBefore(dayjs(f))) to.value = f;
  else if (toMax.value && dayjs(to.value).isAfter(dayjs(toMax.value)))
    to.value = toInputDate(dayjs(toMax.value));
});
</script>

<template>
  <component :is="colIs" v-bind="colAttrs" class="gw-date-range__field">
    <DateTimePicker
      :model-value="from"
      @update:model-value="pickFrom"
      :label="$t('common.from')"
      :min="min"
      :max="max"
      day-time="00:00"
      required
      :stacked="stacked"
    />
  </component>
  <component :is="colIs" v-bind="colAttrs" class="gw-date-range__field">
    <DateTimePicker
      v-model="to"
      :label="$t('common.to')"
      :min="from"
      :max="toMax"
      day-time="23:59"
      required
      :stacked="stacked"
    />
  </component>
</template>
