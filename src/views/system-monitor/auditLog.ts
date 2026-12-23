import type { RouteLocationRaw } from "vue-router";
import type { AuditLogRow } from "@/api";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";

export const PAGE_SIZE = 50;
export const PAGE_SIZES = [50, 100, 200, 500];
export const MAX_DAYS = 31;

/** Badge color of each module, as in the design (others neutral) */
const MODULE_TONE: Record<string, BadgeTone> = {
  USER_MANAGEMENT: "purple",
  DEVICE_MASTER: "primary",
  DESTINATION_ASSIGN: "success",
  DESTINATION_REGISTER: "warning",
};
export const moduleTone = (m: string): BadgeTone => MODULE_TONE[m] ?? "neutral";

/** Removing / closing = red, adding / opening / restoring = green, the rest grey */
export function actionTone(a: string): BadgeTone {
  if (/DELETE|INACTIVE|CLOSE|REMOVE/.test(a)) return "danger";
  if (/INSERT|REGISTER|OPEN|ACTIVE|RESTORE/.test(a)) return "success";
  return "neutral";
}

/** One line of the detail: `key: value · key: value` (objects as JSON) */
export function summary(d: AuditLogRow["detail"]) {
  if (!d || typeof d !== "object") return d == null ? "-" : String(d);
  const text = Object.entries(d)
    .map(([k, v]) => `${k}: ${v !== null && typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" · ");
  return text || "-";
}

/** `YYYY-MM-DD` / `HH:mm:ss.SSS` parts of an API time */
export const datePart = (v: string) => v?.slice(0, 10) ?? "";
export const timePart = (v: string) => v?.slice(11) ?? "";

/** Page that holds the record an entry changed (link in the detail sheet) */
export function recordLink(r: AuditLogRow): RouteLocationRaw | undefined {
  const serial = r.detail?.serialNo;
  switch (r.module) {
    case "DEVICE_MASTER":
      return { name: "device-master" };
    case "DESTINATION_ASSIGN":
      return {
        name: "proxy-assign-destination",
        query: typeof serial === "string" && serial ? { serial } : undefined,
      };
    case "DESTINATION_REGISTER":
      return { name: "proxy-device-registration-log" };
    case "USER_MANAGEMENT":
      return { name: "user-change-password" };
  }
  return undefined;
}
