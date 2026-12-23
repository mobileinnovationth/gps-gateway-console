import dayjs from "dayjs";
import { fail, ok, type Route } from "../kit";

/**
 * Mock routes of System Monitor / Transaction Log.
 * One call every 2 s over the last 30 days, worked out from the time slot (no stored rows),
 * with the destinations and messages of the design.
 */

const STEP_MS = 2000;
const KEEP_DAYS = 30;
const MAX_RANGE_MS = 24 * 3600 * 1000;
const MAX_PAGE_SIZE = 500;
const F = "YYYY-MM-DD HH:mm:ss.SSS";

/** Destinations of the design: [name, url, port, action, success status] */
const TARGETS = [
  ["DLT", "http://gpsservice.dlt.go.th/gps/add/locations", 80, "SendLocation", 200],
  ["LCC", "https://api.lcc.example.co.th/gps/realtime", 443, "SendLocation", 200],
  ["DTC", "https://dtc.example.co.th/gps-realtime-event", 443, "SendEvent", 202],
  ["DTC", "https://dtc.example.co.th/oauth/token", 443, "GetToken", 200],
  ["IEAT", "https://ieat.example.go.th/api/location", 443, "SendLocation", 200],
  ["TDG", "https://tdg.example.co.th/api/v1/locations", 443, "SendLocation", 200],
  ["TDG", "https://tdg.example.co.th/api/v1/cards", 443, "SendCard", 200],
  ["NOSTRA", "https://api.nostra.example.co.th/gps/v1/units", 443, "SendLocation", 200],
  ["ILMS", "https://ilms.example.go.th/api/location", 443, "SendLocation", 200],
] as const;

/** Stable 0–1 value for a slot (and a salt) */
function hash(slot: number, salt: number) {
  let h = Math.imul(slot ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(salt + 1, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The parts of a slot the filters need (cheap; the full row is built for the page only) */
function head(slot: number) {
  const target = TARGETS[Math.floor(hash(slot, 1) * TARGETS.length)];
  const r = hash(slot, 2);
  let status: number | null;
  if (r < 0.03) status = null; // no answer
  else if (r < 0.05) status = 500;
  else if (r < 0.06) status = 503;
  else if (r < 0.08) status = 401;
  else if (r < 0.09) status = 429;
  else if (r < 0.1) status = 400;
  else status = target[4];
  return { target, status };
}

function row(slot: number) {
  const { target, status } = head(slot);
  const [name, url, port, action] = target;
  const send = dayjs(slot * STEP_MS + Math.floor(hash(slot, 3) * STEP_MS));
  const r = hash(slot, 4);
  // Mostly < 1 s; some slow ones; a timeout is ~30 s
  const ms =
    status == null
      ? 30000 + Math.floor(r * 20)
      : r < 0.75
        ? 120 + Math.floor(r * 1000)
        : r < 0.95
          ? 1000 + Math.floor(r * 2500)
          : 5000 + Math.floor(r * 4000);
  const resp = send.add(ms, "millisecond");
  const ok2xx = status != null && status >= 200 && status < 300;
  const body = Math.floor(30 + hash(slot, 5) * 250);
  const message =
    status == null
      ? `Post "${url}": context deadline exceeded`
      : action === "GetToken"
        ? `${name} GetToken ${ok2xx ? "success" : "failed"} status=${status}`
        : `${name} ${action} ${ok2xx ? "success" : "failed"} status=${status} bodySize=${body}`;
  return {
    id: slot - 880_000_000,
    appId: "master_transmitter",
    type: "HTTP",
    protocol: "HTTP",
    destination: url,
    port,
    sendTime: send.format(F),
    responseTime: resp.format(F),
    responseSec: ms / 1000,
    status,
    message: message.slice(0, 200),
    createdAt: resp.add(1, "millisecond").format(F),
  };
}

const API_DATE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

export const routes: Route[] = [
  [
    "POST",
    /^\/sysmon\/transaction-log$/,
    ({ body }) => {
      if (!API_DATE.test(body?.from ?? "") || !API_DATE.test(body?.to ?? ""))
        return fail(400, "from and to are required (yyyy-MM-dd HH:mm:ss)", "VALIDATION_ERROR");
      const from = dayjs(body.from);
      const to = dayjs(body.to);
      if (to.isBefore(from)) return fail(400, "to must not be before from", "VALIDATION_ERROR");
      if (to.diff(from) > MAX_RANGE_MS)
        return fail(400, "date range must not exceed 1 day", "TRANSACTION_LOG_DATE_RANGE_TOO_LARGE");
      const status = body.status == null || body.status === "" ? undefined : Number(body.status);
      if (status !== undefined && !Number.isInteger(status))
        return fail(400, "status must be a number", "VALIDATION_ERROR");
      const dest = typeof body.destination === "string" ? body.destination.trim().toLowerCase() : "";
      const page = Math.max(1, Number(body.page) || 1);
      const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || 50));

      // Only what is still kept (30 days) and not in the future
      const start = Math.max(from.valueOf(), dayjs().subtract(KEEP_DAYS, "day").valueOf());
      const end = Math.min(to.valueOf(), Date.now());
      // Newest first: slots from the end of the range back (a slot's call falls inside it)
      const slots: number[] = [];
      for (let s = Math.floor(end / STEP_MS) - 1; s * STEP_MS >= start; s--) {
        if (!dest && status === undefined) {
          slots.push(s);
          continue;
        }
        const h = head(s);
        if (dest && !h.target[1].toLowerCase().includes(dest)) continue;
        if (status !== undefined && h.status !== status) continue;
        slots.push(s);
      }
      return ok({
        items: slots.slice((page - 1) * pageSize, page * pageSize).map(row),
        total: slots.length,
        page,
        pageSize,
      });
    },
  ],
];
