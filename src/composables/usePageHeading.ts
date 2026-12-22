import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useMenuStore } from "@/stores/menu";

/**
 * Breadcrumb and title of the current page, as in the design:
 * "Device Management / Master", or only the group ("หน้าแรก") for a group shown as a single link.
 */
export function usePageHeading() {
  const route = useRoute();
  const menus = useMenuStore();
  const { t, te } = useI18n();

  const title = computed(() => t(String(route.meta.title ?? "")));
  const breadcrumb = computed(() => {
    const g = menus.groupOf(route.path);
    if (!g) return "";
    const group = te(`group.${g.code}`) ? t(`group.${g.code}`) : g.code;
    return g.single ? group : `${group} / ${title.value}`;
  });

  return { title, breadcrumb };
}
