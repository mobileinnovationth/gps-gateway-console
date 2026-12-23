import dayjs from "dayjs";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";
import { i18n } from "@/i18n";

export const PAGE_SIZES = [50, 100, 200, 500];
/** Largest page the endpoint returns (used by Export) */
export const MAX_PAGE_SIZE = 500;
/** A call that took this long (s) or longer is shown in red */
export const SLOW_SEC = 5;

/** Badge color of an HTTP status: 2xx green, 4xx orange, 5xx / no answer red */
export function statusTone(v: number | null | undefined): BadgeTone {
  if (v == null) return "danger";
  if (v >= 200 && v < 300) return "success";
  if (v >= 400 && v < 500) return "warning";
  return "danger";
}

/** HTTP status, or "no answer" for null (timeout / could not connect) */
export const statusText = (v: number | null | undefined) =>
  v == null ? i18n.global.t("txLog.noAnswer") : String(v);

export const is2xx = (v: number | null | undefined) => v != null && v >= 200 && v < 300;

/** Under 1 s in ms, else seconds with 3 decimals */
export function durationText(sec: number | null | undefined) {
  if (sec == null) return "—";
  const t = i18n.global.t;
  return sec < 1
    ? t("txLog.ms", { n: Math.round(sec * 1000) })
    : t("txLog.sec", { n: sec.toFixed(3) });
}

/** `YYYY-MM-DD` of an API time, or "" */
export const datePart = (v: string | null | undefined) => {
  const d = dayjs(v);
  return v && d.isValid() ? d.format("YYYY-MM-DD") : "";
};

/** `HH:mm:ss.SSS` of an API time, or "" */
export const timePart = (v: string | null | undefined) => {
  const d = dayjs(v);
  return v && d.isValid() ? d.format("HH:mm:ss.SSS") : "";
};

/** Full `YYYY-MM-DD HH:mm:ss.SSS`, or "—" */
export const stamp = (v: string | null | undefined) =>
  datePart(v) ? `${datePart(v)} ${timePart(v)}` : "—";

/** "—" for null, undefined and blank strings */
export const dash = (v: unknown) =>
  v == null || (typeof v === "string" && !v.trim()) ? "—" : String(v);
