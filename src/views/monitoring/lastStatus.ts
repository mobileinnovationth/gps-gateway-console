import dayjs from "dayjs";
import type { DeviceLastStatus, ProxyLastState } from "@/api";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";
import { i18n } from "@/i18n";

const t = i18n.global.t;

/** StatusBadge tone of a device's status */
export const STATUS_TONE: Record<DeviceLastStatus, BadgeTone> = {
  ONLINE: "success",
  OFFLINE: "danger",
  NEVER: "neutral",
};

/** StatusBadge tone of a category: FEL blue, the others (FEP) purple */
export const categoryTone = (categoryId: string): BadgeTone =>
  categoryId === "FEL" ? "primary" : "purple";

/** swipeType 1 = card in, anything else = card out */
export const SWIPE_IN = 1;

/** 35 → "35 s", 125 → "2 min", ... */
export function durationText(sec: number | null | undefined) {
  if (sec == null) return "-";
  const n = Math.abs(sec);
  if (n < 60) return t("lastStatus.unit.sec", { n: Math.round(n) });
  if (n < 3600) return t("lastStatus.unit.min", { n: Math.floor(n / 60) });
  if (n < 86400) return t("lastStatus.unit.hour", { n: Math.floor(n / 3600) });
  return t("lastStatus.unit.day", { n: Math.floor(n / 86400) });
}

/** "1 h 10 min" style, for ages shown next to a time */
export function durationLong(sec: number) {
  const n = Math.max(0, Math.round(sec));
  if (n < 3600) return durationText(n);
  const h = Math.floor(n / 3600);
  if (h >= 24) return durationText(n);
  const m = Math.floor((n % 3600) / 60);
  return m
    ? `${t("lastStatus.unit.hour", { n: h })} ${t("lastStatus.unit.min", { n: m })}`
    : t("lastStatus.unit.hour", { n: h });
}

export const agoText = (sec: number) =>
  t("lastStatus.ago", { age: durationLong(sec) });

/** Seconds between `value` and `now` (ms); null when `value` is empty or invalid */
export function secondsSince(value: string | null | undefined, now: number) {
  if (!value) return null;
  const d = dayjs(value);
  return d.isValid() ? Math.max(0, (now - d.valueOf()) / 1000) : null;
}

export function timeOnly(value: string | null | undefined) {
  if (!value) return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format("HH:mm:ss") : value;
}

export function dateOnly(value: string | null | undefined) {
  if (!value) return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format("YYYY-MM-DD") : value;
}

/** Signed diff: "0 s", "-5 s", "+10 min" */
export function diffText(v: number | null) {
  if (v == null) return "—";
  return (v > 0 ? "+" : v < 0 ? "-" : "") + durationText(v);
}

/** sentStatus for a failed proxy send */
export const PROXY_SENT_FAILED = 2;

export const PROXY_STATE_COLOR: Record<ProxyLastState, string> = {
  SENT: "success",
  PENDING: "warning",
  LAG: "error",
  FAILED: "error",
  NEVER: "grey",
};

/** Date + time with milliseconds, "-" when empty or invalid */
export function dateTimeMs(value: string | null | undefined) {
  if (!value) return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format("YYYY-MM-DD HH:mm:ss.SSS") : value;
}

/** Time with milliseconds, "-" when empty or invalid */
export function timeMs(value: string | null | undefined) {
  if (!value) return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format("HH:mm:ss.SSS") : value;
}

/**
 * Lag and state of one device × proxy line. status / lagSec come from the API
 * when it sends them; otherwise worked out here.
 * Lag = recordTime − sentTime (location only; event lines never lag).
 */
export function proxyLineState(
  r: {
    recordTime?: string | null;
    sentTime?: string | null;
    sentStatus?: number | null;
    typeLocation?: string | null;
    status?: ProxyLastState;
    lagSec?: number | null;
  },
  lagMin: number,
) {
  const isEvent = r.typeLocation?.toLowerCase() === "event";
  let lag: number | null = null;
  if (!isEvent && r.sentTime) {
    if (r.lagSec !== undefined) lag = r.lagSec;
    else {
      const rec = dayjs(r.recordTime);
      const sent = dayjs(r.sentTime);
      lag =
        rec.isValid() && sent.isValid()
          ? Math.max(0, rec.diff(sent, "second"))
          : null;
    }
  }
  const state: ProxyLastState =
    r.status ??
    (!r.sentTime
      ? "NEVER"
      : r.sentStatus === PROXY_SENT_FAILED
        ? "FAILED"
        : lag && lag >= lagMin * 60
          ? "LAG"
          : lag
            ? "PENDING"
            : "SENT");
  return { isEvent, lag, state };
}
