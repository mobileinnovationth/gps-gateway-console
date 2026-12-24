import type { BadgeTone } from "@/components/ui/StatusBadge.vue";

/** DLT sentStatus: 0 = not sent yet, 1 = sent, 2 = failed */
export type DltStatus = "notSent" | "sent" | "failed" | "other";

/** Badge tone of each sentStatus */
export const DLT_STATUS: Record<DltStatus, BadgeTone> = {
  notSent: "neutral",
  sent: "success",
  failed: "danger",
  other: "warning",
};

export function dltStatus(v: number | null | undefined): DltStatus {
  if (v == null || v === 0) return "notSent";
  if (v === 1) return "sent";
  if (v === 2) return "failed";
  return "other";
}

/** pageSize options; the API allows up to 2000 */
export const DLT_PAGE_SIZES = [50, 100, 500, 1000, 2000];
export const DLT_MAX_PAGE_SIZE = 2000;

/**
 * Highlight for receiveTime − recordTime (seconds):
 * 5–<10 min = yellow, 10–30 min = orange, > 30 min = red, under 5 min = none.
 */
export function receiveDelayColor(sec: number | null | undefined) {
  if (sec == null || sec < 5 * 60) return undefined;
  if (sec < 10 * 60) return "caution";
  if (sec <= 30 * 60) return "warning";
  return "error";
}

/** Global table row class for the delay band (app.css row--delay-*), for DataTable row-class */
export function delayRowClass(sec: number | null | undefined) {
  const c = receiveDelayColor(sec);
  return c ? `row--delay-${c}` : undefined;
}

/** Excel row fills matching receiveDelayColor (yellow / orange / red) */
export const DELAY_FILL: Record<string, string> = {
  caution: "#FFF9C4",
  warning: "#FFE0B2",
  error: "#FFCDD2",
};

/** Excel fill for a receive delay in seconds; undefined under 5 min */
export const receiveDelayFill = (sec: number | null | undefined) => {
  const c = receiveDelayColor(sec);
  return c ? DELAY_FILL[c] : undefined;
};
