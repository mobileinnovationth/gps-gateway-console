import dayjs from "dayjs";
import type { Paged, RegisterAction, RegistrationLogRow, RegistrationResult } from "@/api";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";

export const PAGE_SIZE = 50;
/** Largest page the registration endpoints return */
export const MAX_PAGE_SIZE = 500;
export const PAGE_SIZES = [50, 100, 200, MAX_PAGE_SIZE];

/** Badge color of each action / result, as in the design */
export const ACTION_TONE: Record<RegisterAction, BadgeTone> = {
  ADD: "primary",
  UPDATE: "purple",
  REMOVE: "neutral",
};

export const RESULT_TONE: Record<RegistrationResult, BadgeTone> = {
  SUCCESS: "success",
  FAILED: "danger",
};

/** One-line message of a log row: the error, else the destination's code + message, else "-" */
export function shortMessage(r: Pick<RegistrationLogRow, "errorMessage" | "response">) {
  if (r.errorMessage) return r.errorMessage;
  let res = r.response;
  if (typeof res === "string") {
    try {
      res = JSON.parse(res);
    } catch {
      return res || "-";
    }
  }
  if (res && typeof res === "object" && !Array.isArray(res)) {
    const o = res as Record<string, unknown>;
    const text = o.Message ?? o.message;
    if (text != null) return [o.Code ?? o.code, text].filter((x) => x != null && x !== "").join(" ");
  }
  return "-";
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

/** Full `YYYY-MM-DD HH:mm:ss.SSS`, or "-" */
export const stamp = (v: string | null | undefined) =>
  datePart(v) ? `${datePart(v)} ${timePart(v)}` : "-";

/** JSON (or plain text) shown in the detail dialog */
export function pretty(v: unknown) {
  if (v == null || v === "") return "-";
  if (typeof v === "string") {
    try {
      return JSON.stringify(JSON.parse(v), null, 2);
    } catch {
      return v;
    }
  }
  return JSON.stringify(v, null, 2);
}

/** Load every page of a server-paginated list (for Excel export). */
export async function fetchAll<T>(
  load: (page: number, pageSize: number) => Promise<Paged<T>>,
) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const res = await load(page, MAX_PAGE_SIZE);
    rows.push(...res.items);
    if (!res.items.length || rows.length >= res.total) return rows;
  }
}
