<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, ref, useSlots, watch } from "vue";
import { useI18n } from "vue-i18n";
import { VDataTable, VDataTableServer } from "vuetify/components";

/**
 * Table from the design, on Vuetify's data table: semibold grey headers, row dividers,
 * a highlighted row for the item open in a side panel, and the row count / pages underneath.
 * Narrow screens scroll it sideways (min width `minWidth`).
 *
 * Client paging by default. Pass `itemsLength` for server paging: the parent then owns
 * v-model:page / v-model:items-per-page and loads when they change.
 * item.* / header.* / no-data slots pass through to the data table.
 */
const props = withDefaults(
  defineProps<{
    headers: {
      title: string;
      key: string;
      sortable?: boolean;
      align?: "start" | "end" | "center";
      /** Client sort of this column, e.g. numbers stored as text */
      sort?: (a: any, b: any) => number;
    }[];
    items: T[];
    /** Key, or function, that identifies a row, e.g. "mId" */
    itemValue: string | ((item: T) => unknown);
    loading?: boolean;
    /** itemValue of the row to highlight (open in the side panel) */
    selected?: unknown;
    minWidth?: number;
    /** Server paging: total rows on the server */
    itemsLength?: number;
    /** Page sizes to offer (-1 = all rows); the size picker is hidden without it */
    pageSizes?: number[];
    noDataText?: string;
    /** 12px grey headers (DeviceRegistration designs) instead of 13px */
    smallHeaders?: boolean;
    /** Rows open something on click (emits click:row) and show a pointer */
    clickable?: boolean;
    /** Extra classes for a row, e.g. the global row--delay-* fills */
    rowClass?: (item: T) => string | Record<string, boolean> | undefined;
  }>(),
  {
    minWidth: 820,
    selected: undefined,
    itemsLength: undefined,
    pageSizes: undefined,
    noDataText: undefined,
  },
);

const page = defineModel<number>("page", { default: 1 });
const itemsPerPage = defineModel<number>("itemsPerPage", { default: 50 });
/** Column sort. In server mode the parent sorts (or reloads) when it changes */
const sortBy = defineModel<{ key: string; order?: "asc" | "desc" | boolean }[]>("sortBy", { default: () => [] });
const emit = defineEmits<{ "click:row": [item: T] }>();

const slots = useSlots();
const { t } = useI18n();
const server = computed(() => props.itemsLength !== undefined);
const total = computed(() => props.itemsLength ?? props.items.length);
// -1 = every row on one page
const pageCount = computed(() =>
  itemsPerPage.value < 0 ? 1 : Math.max(1, Math.ceil(total.value / itemsPerPage.value)),
);
const sizeOptions = computed(() =>
  (props.pageSizes ?? []).map((n) => ({ title: n < 0 ? t("common.allRows") : String(n), value: n })),
);
// A shorter list (new filter / search) may not reach the current page any more
watch(pageCount, (n) => {
  if (!server.value && page.value > n) page.value = n;
});

function setPageSize(n: number) {
  itemsPerPage.value = n;
  page.value = 1;
}

const passSlots = computed(() =>
  Object.keys(slots).filter((n) => n.startsWith("item.") || n.startsWith("header.") || n === "no-data"),
);

const keyOf = (item: T) =>
  typeof props.itemValue === "function" ? props.itemValue(item) : item[props.itemValue];
const rowProps = ({ item }: { item: T }) => ({
  class: [
    {
      "gw-row--selected": props.selected !== undefined && keyOf(item) === props.selected,
      "gw-row--clickable": props.clickable,
    },
    props.rowClass?.(item),
  ],
});
const onRowClick = (_e: Event, { item }: { item: T }) => {
  if (props.clickable) emit("click:row", item);
};
</script>

<template>
  <div :class="['gw-table', { 'gw-table--small-head': smallHeaders }]" :style="{ '--gw-table-min-width': `${minWidth}px` }">
    <component
      :is="server ? VDataTableServer : VDataTable"
      :page="page"
      :items-per-page="itemsPerPage"
      :headers="headers"
      :items="items"
      :items-length="server ? itemsLength : undefined"
      :item-value="itemValue"
      :loading="loading"
      v-model:sort-by="sortBy"
      :row-props="rowProps"
      @click:row="onRowClick"
      :no-data-text="noDataText ?? t('common.noData')"
      density="comfortable"
      @update:page="(p: number) => (page = p)"
    >
      <template v-for="name in passSlots" :key="name" #[name]="slotProps">
        <slot :name="name" v-bind="slotProps ?? {}" />
      </template>
      <template #bottom>
        <div class="gw-table__foot">
          <span>
            <slot name="footer-info">
              {{
                server
                  ? t("common.pageInfo", { page, size: itemsPerPage, total: total.toLocaleString() })
                  : t("common.showingRows", { n: total.toLocaleString() })
              }}
            </slot>
          </span>
          <span class="gw-table__pager">
            <v-select
              v-if="pageSizes"
              :model-value="itemsPerPage"
              :items="sizeOptions"
              :aria-label="t('common.perPage')"
              density="compact"
              variant="outlined"
              hide-details
              class="gw-table__size"
              @update:model-value="setPageSize"
            />
            <v-pagination
              v-model="page"
              :length="pageCount"
              :total-visible="5"
              density="compact"
              size="small"
              variant="outlined"
              rounded="lg"
            />
          </span>
        </div>
      </template>
    </component>
  </div>
</template>

<style scoped>
.gw-table :deep(table) {
  min-width: var(--gw-table-min-width);
}
.gw-table :deep(.v-data-table__th) {
  color: var(--gw-text-2) !important;
  font-size: var(--gw-font-size-xs);
  font-weight: 600 !important;
  white-space: nowrap;
}
.gw-table--small-head :deep(.v-data-table__th) {
  color: var(--gw-text-3) !important;
  font-size: var(--gw-font-size-2xs);
}
/* Two-line cells (value + grey line under it) read from the top */
.gw-table :deep(.v-data-table__td) {
  vertical-align: top;
  padding-top: 10px !important;
  padding-bottom: 10px !important;
}
.gw-table :deep(.v-data-table__td) {
  font-size: var(--gw-font-size-sm);
}
.gw-table :deep(tbody > tr > td) {
  border-top: 1px solid var(--gw-border-row);
  border-bottom: 0 !important;
}
.gw-table :deep(tr.gw-row--selected > td) {
  background: var(--gw-selected-row);
}
.gw-table :deep(tr.gw-row--clickable) {
  cursor: pointer;
}
.gw-table__foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--gw-space-2);
  padding: var(--gw-space-3) var(--gw-space-4);
  border-top: 1px solid var(--gw-border);
  font-size: var(--gw-font-size-xs);
  color: var(--gw-text-2);
}
.gw-table__pager {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--gw-space-2);
}
.gw-table__size {
  width: 96px;
  flex: none;
}
</style>
