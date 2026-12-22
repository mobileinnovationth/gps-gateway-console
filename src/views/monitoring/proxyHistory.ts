import dayjs from "dayjs";
import type { DeviceProxyHistoryResponse } from "@/api";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";

/** One proxy send: sent on time, sent late, failed or not sent yet */
export type ProxySendState = "sent" | "slow" | "failed" | "notSent";

/** sentTime − recordTime above this (seconds) counts as a late send */
export const PROXY_SLOW_SEC = 30;

/** Badge tone of each state (design: ok / warn / bad / mute) */
export const PROXY_SEND_TONE: Record<ProxySendState, BadgeTone> = {
  sent: "success",
  slow: "warning",
  failed: "danger",
  notSent: "neutral",
};

/** API status values (when sent) mapped to a state */
const API_STATUS: Record<string, ProxySendState> = {
  SENT: "sent",
  SLOW: "slow",
  FAILED: "failed",
  FAIL: "failed",
  PENDING: "notSent",
  NOT_SENT: "notSent",
  NEVER: "notSent",
};

/** sentTime − recordTime in seconds: delaySec from the API, else worked out here */
export function sendDelay(r: DeviceProxyHistoryResponse): number | null {
  if (r.delaySec != null) return r.delaySec;
  if (!r.sentTime || !r.recordTime) return null;
  const a = dayjs(r.recordTime);
  const b = dayjs(r.sentTime);
  return a.isValid() && b.isValid() ? b.diff(a, "millisecond") / 1000 : null;
}

/** receiveTime − recordTime in seconds; null when either time is missing */
export function receiveDelay(r: DeviceProxyHistoryResponse): number | null {
  if (!r.receiveTime || !r.recordTime) return null;
  const a = dayjs(r.recordTime);
  const b = dayjs(r.receiveTime);
  return a.isValid() && b.isValid() ? b.diff(a, "millisecond") / 1000 : null;
}

/** status from the API, else: sentStatus 2 = failed · no sentTime = not sent · over 30 s = slow */
export function sendState(r: DeviceProxyHistoryResponse): ProxySendState {
  const api = r.status && API_STATUS[String(r.status).toUpperCase()];
  if (api) return api;
  if (r.sentStatus === 2) return "failed";
  if (!r.sentTime) return "notSent";
  const d = sendDelay(r);
  return d != null && d > PROXY_SLOW_SEC ? "slow" : "sent";
}

/** Driver keys inside locationJson, per proxy (ACC, SCCC, NYT) */
const DRIVER_KEYS = [
  "driverId",
  "driver_id",
  "driver_dlt_id",
  "driver_dlt_id1",
  "driver",
];

/** driverId from the API, else from locationJson; "" when there is none */
export function driverOf(r: DeviceProxyHistoryResponse): string {
  if (r.driverId != null) return String(r.driverId).trim();
  let j = r.locationJson;
  if (typeof j === "string") {
    try {
      j = JSON.parse(j);
    } catch {
      return "";
    }
  }
  if (!j || typeof j !== "object") return "";
  const o = j as Record<string, unknown>;
  for (const k of DRIVER_KEYS) {
    const v = o[k];
    if (v != null && String(v).trim()) return String(v).trim();
  }
  return "";
}
