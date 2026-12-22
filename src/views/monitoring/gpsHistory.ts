import dayjs from "dayjs";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";

/** One raw provider row (FEL or FEP); the response has no fixed schema */
export type GpsItem = Record<string, unknown>;

/** Field as text; "" for null / undefined / blank */
export function str(v: unknown) {
  return v == null ? "" : String(v).trim();
}

/** Field as a number; null when missing or not numeric */
export function num(v: unknown) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Badge tone for a type_data value: alarms / failed swipes red, idle / off amber, on green,
 *  swipe out purple, other card swipes blue, the rest (location, tracking) grey */
export function typeTone(type: string): BadgeTone {
  const t = type.toLowerCase();
  if (/harsh|over_?speed|crash|alarm|sos|tow|jam|fail/.test(t)) return "danger";
  if (/idle|_off$|stop|low/.test(t)) return "warning";
  if (/_on$|start/.test(t)) return "success";
  if (/swipe_?out|card_?out/.test(t)) return "purple";
  if (/swipe|card|driver/.test(t)) return "primary";
  return "neutral";
}

/** receiveTime − recordTime in seconds; null when either is missing */
export function receiveDelay(r: GpsItem) {
  const a = dayjs(str(r.recordTime));
  const b = dayjs(str(r.receiveTime));
  if (!str(r.recordTime) || !str(r.receiveTime) || !a.isValid() || !b.isValid())
    return null;
  return b.diff(a, "millisecond") / 1000;
}

/** FEL card data (track1 / track2): "นายสมชาย ใจดี · 3100700123456 · {expires}"; "" when no card */
export function driverText(r: GpsItem, expiresLabel: (v: string) => string) {
  const name = [
    str(r.driver_title) + str(r.driver_first_name),
    str(r.driver_surname),
  ]
    .filter(Boolean)
    .join(" ");
  const id = str(r.driver_personal_card_id) || str(r.driver_id);
  const exp = str(r.driver_card_expires);
  return [name, id, exp && expiresLabel(exp)].filter(Boolean).join(" · ");
}
