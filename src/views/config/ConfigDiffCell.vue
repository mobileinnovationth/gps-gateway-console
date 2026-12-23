<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { ConfigRow } from "@/api";
import StatusBadge, { type BadgeTone } from "@/components/ui/StatusBadge.vue";
import { diffText } from "./configForm";

/** "config เทียบค่าเริ่มต้น" cell: a pill (broken JSON / no default / N keys differ / = default) and the first diff under it. */
const props = defineProps<{ row: ConfigRow }>();
const { t } = useI18n();

const cell = computed<{ text: string; sub: string; tone: BadgeTone }>(() => {
  const r = props.row;
  if (r.configInvalid) return { text: t("cfg.diff.invalid"), sub: t("cfg.diff.invalidSub"), tone: "danger" };
  if (r.diffs == null) return { text: t("cfg.diff.none"), sub: t("cfg.diff.noneSub"), tone: "neutral" };
  const d = r.diffs.map((x) => diffText(x, t));
  if (!d.length) return { text: t("cfg.diff.same"), sub: "", tone: "neutral" };
  return { text: t("cfg.diff.differ", { n: d.length }), sub: d[0] + (d.length > 1 ? " …" : ""), tone: "primary" };
});
</script>

<template>
  <div class="cfg-diff">
    <StatusBadge :tone="cell.tone">{{ cell.text }}</StatusBadge>
    <div v-if="cell.sub" class="cfg-diff__sub">{{ cell.sub }}</div>
  </div>
</template>

<style scoped>
.cfg-diff {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}
.cfg-diff__sub {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--gw-font-mono);
  font-size: var(--gw-font-size-2xs);
  color: var(--gw-text-3);
}
</style>
