import { onMounted, onUnmounted, ref, watch, type Ref } from "vue";
import { usePageActive } from "@/composables/usePageActive";

/** Choices of the design's auto refresh select, in seconds (0 = off) */
export const AUTO_REFRESH_OPTIONS = [0, 30, 60, 300] as const;

/**
 * Auto refresh for monitoring pages: ticks every second and calls `load` when the
 * countdown hits 0. Paused while a load is running, `enabled()` is false, the browser
 * tab is hidden, the page's tab is in the background or the user is idle
 * (usePageActive); coming back after a pause refreshes at once.
 * `now` ticks every second too, for "x ago" texts between loads (no API call).
 * Call `reset()` when loading by hand, so the countdown starts over.
 */
export function useAutoRefresh(
  load: () => unknown,
  opts: { loading: Ref<boolean>; enabled?: () => boolean; interval?: number },
) {
  const interval = ref(opts.interval ?? 60);
  const countdown = ref(interval.value);
  const now = ref(Date.now());
  const { active } = usePageActive(() => (countdown.value = 1));

  const reset = () => (countdown.value = interval.value);
  watch(interval, reset);

  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    timer = setInterval(() => {
      if (document.hidden) return;
      now.value = Date.now();
      if (!active.value || !interval.value || opts.loading.value) return;
      if (opts.enabled && !opts.enabled()) return;
      if (--countdown.value <= 0) {
        reset();
        load();
      }
    }, 1000);
  });
  onUnmounted(() => clearInterval(timer));

  return { interval, countdown, now, active, reset };
}
