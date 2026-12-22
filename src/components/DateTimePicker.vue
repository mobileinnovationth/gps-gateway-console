<script setup lang="ts">
import dayjs from "dayjs";
import { computed, ref, watch } from "vue";
import FormField from "@/components/ui/FormField.vue";
import { toInputDate } from "@/utils/format";

// Value is a datetime-local string `YYYY-MM-DDTHH:mm`
const model = defineModel<string>({ required: true });
const props = defineProps<{
  label?: string;
  min?: string;
  max?: string;
  /** Recommendation shown under the field, e.g. the allowed range */
  hint?: string;
  required?: boolean;
  /** Time (HH:mm) set whenever a new day is picked, e.g. 00:00 / 23:59 */
  dayTime?: string;
  /** Design layout: the label above a 44px field (FormField) instead of inside it */
  stacked?: boolean;
}>();

function pickDate(d: unknown) {
  date.value = d as Date;
  if (props.dayTime) time.value = props.dayTime;
}

const open = ref(false);
const date = ref<Date>(new Date());
const time = ref("00:00");

const display = computed(() => {
  const d = dayjs(model.value);
  return d.isValid() ? d.format("DD MMM YYYY , HH:mm") : "";
});
// Limit days via allowed-dates instead of min/max: v-date-picker's min/max
// also restrict the year/month lists, which locked the year selection
function allowedDates(value: unknown) {
  const d = dayjs(value as Date);
  if (props.min && d.isBefore(dayjs(props.min), "day")) return false;
  if (props.max && d.isAfter(dayjs(props.max), "day")) return false;
  return true;
}

// Start from the current value each time the picker opens
watch(open, (v) => {
  if (!v) return;
  const d = dayjs(model.value);
  date.value = d.isValid() ? d.toDate() : new Date();
  time.value = d.isValid() ? d.format("HH:mm") : "00:00";
});

function apply() {
  const [h = 0, m = 0] = time.value.split(":").map(Number);
  let d = dayjs(date.value).hour(h).minute(m).second(0);
  // The calendar only limits the day, so clamp the time too
  if (props.min && d.isBefore(dayjs(props.min))) d = dayjs(props.min);
  if (props.max && d.isAfter(dayjs(props.max))) d = dayjs(props.max);
  model.value = toInputDate(d);
  open.value = false;
}
</script>

<template>
  <component :is="stacked ? FormField : 'div'" v-bind="stacked ? { label, required } : {}">
  <v-menu
    v-model="open"
    :close-on-content-click="false"
    location="bottom start"
  >
    <template #activator="{ props: menuProps }">
      <v-text-field
        v-bind="menuProps"
        :model-value="display"
        :label="stacked ? undefined : label"
        :class="stacked ? 'gw-field' : { required }"
        prepend-inner-icon="mdi-calendar-clock"
        density="compact"
        :hint="hint"
        :persistent-hint="!!hint"
        :hide-details="hint ? false : 'auto'"
        :rules="required ? [() => !!model || $t('common.required')] : []"
        readonly
      />
    </template>
    <v-card min-width="328">
      <v-date-picker
        :model-value="date"
        @update:model-value="pickDate"
        :allowed-dates="allowedDates"
        hide-header
        show-adjacent-months
      />
      <div class="px-4">
        <v-text-field
          v-model="time"
          type="time"
          :label="$t('common.time')"
          prepend-inner-icon="mdi-clock-outline"
          density="compact"
          hide-details
        />
      </div>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="outlined" @click="open = false">{{
          $t("common.cancel")
        }}</v-btn>
        <v-btn color="primary" variant="flat" @click="apply">{{
          $t("common.ok")
        }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-menu>
  </component>
</template>
