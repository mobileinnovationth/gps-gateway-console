/**
 * Mock routes of System Configuration (App / Category / Destination / DestinationSchedule).
 * Rows come from the designs (Cfg*.dc.html). GET answers the diffs against the default, so the
 * page doesn't work them out; PATCH / reset change the rows and the next GET shows the result.
 */
import { fail, ok, type Route } from "./kit";

type Obj = Record<string, unknown>;
const clone = <T>(v: T): T => (v == null ? v : JSON.parse(JSON.stringify(v)));
const nowText = () => {
  const d = new Date();
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
};

/** Leaf values by dotted path; an empty object / array is a leaf */
function leaves(o: unknown, pre = "", out: Obj = {}): Obj {
  if (o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length) {
    for (const [k, v] of Object.entries(o)) leaves(v, pre ? `${pre}.${k}` : k, out);
  } else if (pre) out[pre] = o;
  return out;
}

interface ConfigBits {
  config: unknown;
  defaultConfig: Obj | null;
  configInvalid?: boolean;
}

function diffs(r: ConfigBits) {
  if (r.configInvalid || r.defaultConfig == null) return null;
  const d = leaves(r.defaultConfig);
  const c = leaves(r.config ?? {});
  const out: Obj[] = [];
  for (const [k, v] of Object.entries(c)) {
    if (!(k in d)) out.push({ key: k, default: null, current: v, added: true });
    else if (v === "***") continue;
    else if (JSON.stringify(v) !== JSON.stringify(d[k])) out.push({ key: k, default: d[k], current: v });
  }
  return out;
}
const withDiffs = <R extends ConfigBits>(r: R) => ({ ...r, diffs: diffs(r) });

/** Keys of the default that the new config dropped */
const missingKeys = (r: ConfigBits, cfg: unknown) => {
  const c = leaves(cfg ?? {});
  return Object.keys(leaves(r.defaultConfig ?? {})).filter((k) => !(k in c));
};

/** Secret leaves sent back as "***" keep the stored value */
function keepSecrets(next: unknown, prev: unknown): unknown {
  if (next === "***") return prev;
  if (next && typeof next === "object" && !Array.isArray(next)) {
    const p = prev && typeof prev === "object" ? (prev as Obj) : {};
    return Object.fromEntries(Object.entries(next).map(([k, v]) => [k, keepSecrets(v, p[k])]));
  }
  return next;
}

/** Checks a config sent in a PATCH; returns an error message or null */
function checkConfig(r: ConfigBits, cfg: unknown, max: number) {
  if (cfg === null || typeof cfg !== "object") return "config must be a JSON object or array";
  if (Array.from(JSON.stringify(cfg)).length > max) return `config must not exceed ${max} characters`;
  const m = missingKeys(r, cfg);
  return m.length ? `config missing keys from default: ${m.join(", ")}` : null;
}

function only(body: unknown, allowed: string[], prefix: string) {
  if (!body || typeof body !== "object") return fail(400, "body must be a JSON object", `${prefix}_INVALID_REQUEST`);
  const keys = Object.keys(body);
  const extra = keys.filter((k) => !allowed.includes(k));
  if (extra.length) return fail(400, `field ${extra[0]} can't be changed`, `${prefix}_INVALID_REQUEST`);
  if (!keys.length) return fail(400, "nothing to update", `${prefix}_NOTHING_TO_UPDATE`);
  return null;
}

/** Stores a checked config (secrets sent as "***" keep their value) */
function setConfig(r: ConfigBits, cfg: unknown) {
  r.config = keepSecrets(cfg, r.config);
  r.configInvalid = false;
}

// ---- App ----

const STATUS_OPTIONS = ["RUNNING", "STOPPED", "MAINTENANCE"];
const GW_DEF = {
  generator: { intervalsec: 15, fel: true, fep: true },
  transmitter: { enabled: true, autoregister: true, defaultintervalsec: 15, checkmaxsec: 15, refreshsec: 60, maxconcurrent: 3, timeoutsec: 120 },
  db: { password: "***" },
};

interface App extends ConfigBits {
  appId: string;
  appName: string;
  version: string | null;
  status: string;
  lastStatus: string | null;
  updatedAt: string | null;
}

const app = (appId: string, appName: string, version: string, status: string, lastStatus: string, updatedAt: string, config: unknown, defaultConfig: Obj | null, configInvalid = false): App =>
  ({ appId, appName, version, status, lastStatus, updatedAt, config, defaultConfig, configInvalid });

const APPS: App[] = [
  app("master_gateway", "Master Gateway", "2.1.0", "RUNNING", "SUCCESS", "2026-11-05 08:00:05.389",
    { ...clone(GW_DEF), transmitter: { ...GW_DEF.transmitter, maxconcurrent: 5 } }, clone(GW_DEF)),
  app("master_generatorfel", "Gen FEL", "2.1.0", "RUNNING", "SUCCESS", "2026-11-05 16:38:49.732", {}, {}),
  app("master_generatorfep", "Gen FEP", "2.1.0", "RUNNING", "SUCCESS", "2026-11-05 16:38:33.586", {}, {}),
  app("master_transmitter", "Transmitter", "2.1.0", "RUNNING", "SUCCESS", "2026-11-05 16:39:46.687", {}, {}),
  app("master_data_worker", "Data Worker", "1.2.0", "RUNNING", "SUCCESS", "2026-11-05 14:28:48.664",
    { monitor: { expectedsec: 360 }, batchsize: 1000 }, { monitor: { expectedsec: 360 }, batchsize: 500 }),
  app("felite_master", "FE-Lite Master Sync", "1.1.0", "MAINTENANCE", "SUCCESS", "2026-11-05 12:30:10.279",
    { api: { url: "https://felite.example/api", token: "***" } }, { api: { url: "https://felite.example/api", token: "***" } }),
  app("felite_eventdata_archive", "FE-Lite Event Archive", "1.0.1", "ERROR", "FAILED", "2026-11-05 09:47:18.681",
    { monitor: { expectedsec: 43200 } }, { monitor: { expectedsec: 43200 } }),
  app("felite_eventdata_clear", "FE-Lite Event Clear", "1.0.1", "RUNNING", "SUCCESS", "2026-11-04 03:00:04.281",
    null, { monitor: { expectedsec: 300 } }, true),
];

// ---- Category ----

interface Category extends ConfigBits {
  categoryId: string;
  categoryName: string;
  deleted: boolean;
  updatedAt: string | null;
}

const CAT_DEF = { maxback: 60, safety_time: 60, limit_location: 500, chunk_size: 500 };
const CATEGORIES: Category[] = [
  { categoryId: "FEL", categoryName: "FELite", deleted: false, updatedAt: "2026-10-28 09:12:40.481",
    config: { ...CAT_DEF, safety_time: 30 }, defaultConfig: clone(CAT_DEF) },
  { categoryId: "FEP", categoryName: "FEPro", deleted: false, updatedAt: "2026-10-28 09:12:40.481",
    config: clone(CAT_DEF), defaultConfig: clone(CAT_DEF) },
  { categoryId: "WLN", categoryName: "Wialon (เดิม)", deleted: true, updatedAt: "2026-06-01 10:00:00.167",
    config: null, configInvalid: true, defaultConfig: clone(CAT_DEF) },
];

// ---- Destination ----

interface Destination extends ConfigBits {
  tmId: number;
  proxyCode: string | null;
  tmType: string | null;
  description: string | null;
  connectionType: string | null;
  urlType: string | null;
  url: string | null;
  method: string | null;
  deviceCount: number;
  lastTlId: number | null;
  lastSentAt: string | null;
  deleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

const DEVICES: Record<number, number> = { 1: 7, 2: 9, 3: 101, 6: 111, 7: 111, 21: 7, 22: 7, 5: 0 };
function dest(tmId: number, proxyCode: string | null, tmType: string | null, description: string | null, url: string, method: string | null, extra: Partial<Destination> = {}): Destination {
  const r: Destination = {
    tmId, proxyCode, tmType, description, connectionType: "HTTP", urlType: "REST", url, method,
    config: {}, defaultConfig: null, lastTlId: 5821000 + tmId * 137, lastSentAt: "2026-11-05 16:39:46.687",
    deleted: false, createdAt: "2026-01-15 09:30:00.103", updatedAt: "2026-10-28 10:00:00.227",
    deviceCount: DEVICES[tmId] ?? 0, ...extra,
  };
  if (!("defaultConfig" in extra)) r.defaultConfig = clone((r.config ?? {}) as Obj);
  return r;
}

const DESTINATIONS: Destination[] = [
  dest(1, "IEAT", "location", "IEAT ส่งตำแหน่ง", "https://api.ieat.example/v1/location", "POST",
    { config: { vender_id: "MI01", card_reader: "Y" }, defaultConfig: { vender_id: "MI01", card_reader: "N" } }),
  dest(2, "DIW", "location", "กรมโรงงาน", "https://gps.diw.example/api/track", "POST"),
  dest(3, "ILMS", "location", "ILMS", "https://ilms.example/api/v2/gps", "POST", { config: { vendor_id: 102 } }),
  dest(6, "DTC", "location", "DTC ตำแหน่ง", "https://dtc.example/api/location", "POST"),
  dest(7, "DTC", "event", "DTC เหตุการณ์", "https://dtc.example/api/event", "POST"),
  dest(13, "NYT", "location", null, "34.87.85.157:6015", null, {
    deviceCount: 77, connectionType: "TCP", urlType: "IP", lastSentAt: "2026-10-20 14:28:53.532",
    config: { contimeout: 5, cutoff: 2, iotimeout: 2, keepalivedur: 30, retrymax: 3, rows: 5000, vendor_id: 15 },
  }),
  dest(8, "DLT", "location", "กรมการขนส่ง", "https://dlt.example/gps/receive", "POST", { deviceCount: 1603 }),
  dest(21, "IEAT", "reg_add", "IEAT register", "https://api.ieat.example/v1/unit", "POST", {
    lastSentAt: null, lastTlId: null, config: { successCodes: [200, 201], timeoutSec: 30 }, defaultConfig: { successCodes: [200, 201], timeoutSec: 20 },
  }),
  dest(22, "IEAT", "reg_remove", "IEAT remove", "https://api.ieat.example/v1/unit/{unit_id}", "DELETE", { lastSentAt: null, lastTlId: null }),
  dest(31, null, null, "เส้นทดสอบ (ยังไม่ผูก proxy)", "https://test.example/hook", "POST", {
    lastSentAt: null, lastTlId: null, deviceCount: 0, config: null, configInvalid: true, defaultConfig: { timeoutSec: 20 },
  }),
  dest(5, "NOSTRA", "location", "NOSTRA (เดิม)", "https://nostra.example/api", "POST", { deleted: true, lastSentAt: "2026-09-12 11:20:00.266" }),
];

// ---- DestinationSchedule ----

interface Schedule {
  tmId: number;
  proxyCode: string | null;
  tmType: string | null;
  description: string | null;
  intervalSec: number;
  status: string;
  lastRunAt: string | null;
  nextRunAt: string | null;
  updatedAt: string | null;
  destinationDeleted: boolean;
}

const sch = (tmId: number, proxyCode: string, tmType: string | null, description: string | null, intervalSec: number, status: string, lastRunAt: string | null, nextRunAt: string | null, extra: Partial<Schedule> = {}): Schedule =>
  ({ tmId, proxyCode, tmType, description, intervalSec, status, lastRunAt, nextRunAt, updatedAt: "2026-10-28 10:00:00.227", destinationDeleted: false, ...extra });

const SCHEDULES: Schedule[] = [
  sch(1, "IEAT", "location", "IEAT ส่งตำแหน่ง", 60, "ACTIVE", "2026-11-05 16:39:01.204", "2026-11-05 16:40:01.204"),
  sch(2, "DIW", "location", "กรมโรงงาน", 60, "ACTIVE", "2026-11-05 16:39:13.518", "2026-11-05 16:40:13.518"),
  sch(3, "ILMS", "location", "ILMS", 60, "ACTIVE", "2026-11-05 16:39:26.072", "2026-11-05 16:40:26.072"),
  sch(6, "DTC", "location", "DTC ตำแหน่ง", 15, "ACTIVE", "2026-11-05 16:39:44.391", "2026-11-05 16:39:59.391"),
  sch(7, "DTC", "event", "DTC เหตุการณ์", 15, "ACTIVE", "2026-11-05 16:39:40.836", "2026-11-05 16:39:55.836"),
  sch(8, "DLT", "location", "กรมการขนส่ง", 30, "ACTIVE", "2026-11-05 16:39:22.650", "2026-11-05 16:39:52.650"),
  sch(11, "TDG", "send_card", "TDG รูดบัตร", 30, "ACTIVE", "2026-11-05 16:39:30.117", "2026-11-05 16:40:00.117"),
  sch(31, "TEST", null, null, 60, "INACTIVE", null, null, { destinationDeleted: true }),
  sch(5, "NOSTRA", "location", "NOSTRA (เดิม)", 60, "INACTIVE", "2026-09-12 11:20:00.266", null, { destinationDeleted: true, updatedAt: "2026-09-12 11:20:05.012" }),
];

const countBy = <R>(rows: R[], keyOf: (r: R) => string, keys: string[]) => {
  const o: Record<string, number> = { ALL: rows.length };
  for (const k of keys) o[k] = 0;
  for (const r of rows) {
    const k = keyOf(r);
    if (k in o && k !== "ALL") o[k]++;
  }
  return o;
};

/** Generic config PATCH / reset for App, Category and Destination */
function patchConfig(r: ConfigBits & { updatedAt: string | null }, body: Obj, prefix: string, max: number, changed: string[]) {
  if (!("config" in body)) return null;
  const err = checkConfig(r, body.config, max);
  if (err) return fail(400, err, `${prefix}_INVALID_REQUEST`);
  if (JSON.stringify(body.config) !== JSON.stringify(r.config) || r.configInvalid) changed.push("config");
  setConfig(r, body.config);
  return null;
}

function resetConfig(r: (ConfigBits & { updatedAt: string | null }) | undefined, prefix: string) {
  if (!r) return fail(404, "not found", `${prefix}_NOT_FOUND`);
  if (r.defaultConfig == null) return fail(400, "no default config", `${prefix}_NO_DEFAULT`);
  r.config = clone(r.defaultConfig);
  r.configInvalid = false;
  r.updatedAt = nowText();
  return ok({ fields: ["config"] });
}

export const configRoutes: Route[] = [
  // App
  ["GET", /^\/config\/apps$/, () =>
    ok({
      items: APPS.map(withDiffs),
      summary: countBy(APPS, (r) => r.status, ["RUNNING", "STOPPED", "MAINTENANCE", "ERROR"]),
      statusOptions: STATUS_OPTIONS,
    })],
  ["PATCH", /^\/config\/apps\/([^/]+)$/, ({ body }, [id]) => {
    const p = "CONFIG_APP";
    const r = APPS.find((a) => a.appId === decodeURIComponent(id));
    if (!r) return fail(404, `app ${id} not found`, `${p}_NOT_FOUND`);
    const bad = only(body, ["version", "status", "config"], p);
    if (bad) return bad;
    const changed: string[] = [];
    if ("version" in body) {
      const v = body.version == null ? null : String(body.version).trim() || null;
      if (v && Array.from(v).length > 50) return fail(400, "version must not exceed 50 characters", `${p}_INVALID_REQUEST`);
      if (v !== r.version) changed.push("version");
      r.version = v;
    }
    if ("status" in body) {
      if (!STATUS_OPTIONS.includes(body.status)) return fail(400, `status must be one of ${STATUS_OPTIONS.join(", ")}`, `${p}_INVALID_REQUEST`);
      if (body.status !== r.status) changed.push("status");
      r.status = body.status;
    }
    const cfgErr = patchConfig(r, body, p, 1_000_000, changed);
    if (cfgErr) return cfgErr;
    r.updatedAt = nowText();
    return ok({ fields: changed });
  }],
  ["POST", /^\/config\/apps\/([^/]+)\/reset$/, (_, [id]) =>
    resetConfig(APPS.find((a) => a.appId === decodeURIComponent(id)), "CONFIG_APP")],

  // Category
  ["GET", /^\/config\/categories$/, () =>
    ok({
      items: CATEGORIES.map(withDiffs),
      summary: countBy(CATEGORIES, (r) => (r.deleted ? "DELETED" : "ACTIVE"), ["ACTIVE", "DELETED"]),
    })],
  ["PATCH", /^\/config\/categories\/([^/]+)$/, ({ body }, [id]) => {
    const p = "CONFIG_CATEGORY";
    const r = CATEGORIES.find((c) => c.categoryId === decodeURIComponent(id));
    if (!r) return fail(404, `category ${id} not found`, `${p}_NOT_FOUND`);
    const bad = only(body, ["deleted", "config"], p);
    if (bad) return bad;
    const changed: string[] = [];
    if ("deleted" in body) {
      if (typeof body.deleted !== "boolean") return fail(400, "deleted must be true or false", `${p}_INVALID_REQUEST`);
      if (body.deleted !== r.deleted) changed.push("deleted");
      r.deleted = body.deleted;
    }
    const cfgErr = patchConfig(r, body, p, 1000, changed);
    if (cfgErr) return cfgErr;
    r.updatedAt = nowText();
    return ok({ fields: changed });
  }],
  ["POST", /^\/config\/categories\/([^/]+)\/reset$/, (_, [id]) =>
    resetConfig(CATEGORIES.find((c) => c.categoryId === decodeURIComponent(id)), "CONFIG_CATEGORY")],

  // Destination
  ["GET", /^\/config\/destinations$/, () =>
    ok({
      items: DESTINATIONS.map(withDiffs),
      summary: countBy(DESTINATIONS, (r) => (r.deleted ? "DELETED" : "ACTIVE"), ["ACTIVE", "DELETED"]),
    })],
  ["PATCH", /^\/config\/destinations\/(\d+)$/, ({ body }, [id]) => {
    const p = "CONFIG_DESTINATION";
    const r = DESTINATIONS.find((d) => d.tmId === Number(id));
    if (!r) return fail(404, `destination tmId ${id} not found`, `${p}_NOT_FOUND`);
    const bad = only(body, ["deleted", "config"], p);
    if (bad) return bad;
    const changed: string[] = [];
    if ("deleted" in body) {
      if (typeof body.deleted !== "boolean") return fail(400, "deleted must be true or false", `${p}_INVALID_REQUEST`);
      if (body.deleted !== r.deleted) changed.push("deleted");
      r.deleted = body.deleted;
    }
    const cfgErr = patchConfig(r, body, p, 500, changed);
    if (cfgErr) return cfgErr;
    r.updatedAt = nowText();
    // The line's schedule follows: off = INACTIVE, on = ACTIVE (only reported when it really changed)
    const s = SCHEDULES.find((x) => x.tmId === r.tmId);
    if (s && "deleted" in body) {
      s.destinationDeleted = r.deleted;
      const want = r.deleted ? "INACTIVE" : "ACTIVE";
      if (s.status !== want) {
        s.status = want;
        s.updatedAt = nowText();
        changed.push("schedule.status");
      }
    }
    return ok({ fields: changed });
  }],
  ["POST", /^\/config\/destinations\/(\d+)\/reset$/, (_, [id]) =>
    resetConfig(DESTINATIONS.find((d) => d.tmId === Number(id)), "CONFIG_DESTINATION")],

  // DestinationSchedule
  ["GET", /^\/config\/destination-schedules$/, () =>
    ok({
      items: SCHEDULES.map((s) => ({ ...s })),
      summary: countBy(SCHEDULES, (r) => r.status, ["ACTIVE", "INACTIVE"]),
    })],
  ["PATCH", /^\/config\/destination-schedules\/(\d+)$/, ({ body }, [id]) => {
    const p = "CONFIG_SCHEDULE";
    const r = SCHEDULES.find((s) => s.tmId === Number(id));
    if (!r) return fail(404, `schedule tmId ${id} not found`, `${p}_NOT_FOUND`);
    const bad = only(body, ["intervalSec", "status"], p);
    if (bad) return bad;
    const changed: string[] = [];
    if ("intervalSec" in body) {
      const n = body.intervalSec;
      if (!Number.isInteger(n) || n < 15 || n > 300) return fail(400, "intervalSec must be between 15 and 300", `${p}_INVALID_REQUEST`);
      if (n !== r.intervalSec) changed.push("intervalSec");
      r.intervalSec = n;
    }
    if ("status" in body) {
      if (!["ACTIVE", "INACTIVE"].includes(body.status)) return fail(400, "status must be ACTIVE or INACTIVE", `${p}_INVALID_REQUEST`);
      if (body.status === "ACTIVE" && r.destinationDeleted)
        return fail(400, `destination tmId ${r.tmId} is deleted, enable it via PATCH /config/destinations/${r.tmId}`, `${p}_DESTINATION_DELETED`);
      if (body.status !== r.status) changed.push("status");
      r.status = body.status;
    }
    r.updatedAt = nowText();
    return ok({ fields: changed });
  }],
];
