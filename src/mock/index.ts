/**
 * Mock API for checking the UI without a backend (`npm run dev:mock`).
 * Only loaded when VITE_MOCK=true; production builds drop it.
 * Data is generated from a fixed seed, times are relative to now.
 */
import dayjs, { type Dayjs } from "dayjs";
import { pages } from "@/config/menu";

import { fail, msg, MockReply, ok, type Handler, type Json } from "./kit";
import { configRoutes } from "./config";
import { sysmonRoutes } from "./sysmon";

// ---------- helpers ----------
let seed = 20261221;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const F = "YYYY-MM-DD HH:mm:ss";
const fmt = (d: Dayjs) => d.format(F);
const now = () => dayjs();
function paged<T>(rows: T[], page = 1, pageSize = 50) {
  const p = Math.max(1, Number(page) || 1);
  const s = Math.max(1, Number(pageSize) || 50);
  return { items: rows.slice((p - 1) * s, p * s), total: rows.length, page: p, pageSize: s };
}
/** Receive delay in seconds, spread so every highlight band shows up */
const recvDelaySec = () => {
  const r = rand();
  if (r < 0.7) return int(1, 120); // none
  if (r < 0.82) return int(300, 590); // caution  5–10 min
  if (r < 0.92) return int(600, 1800); // warning 10–30 min
  return int(1801, 5400); // error > 30 min
};

// ---------- master data ----------
const PROVINCES = [
  { provinceId: 10, provinceName: "กรุงเทพมหานคร", provinceShortName: "กท" },
  { provinceId: 50, provinceName: "เชียงใหม่", provinceShortName: "ชม" },
  { provinceId: 20, provinceName: "ชลบุรี", provinceShortName: "ชบ" },
  { provinceId: 30, provinceName: "นครราชสีมา", provinceShortName: "นม" },
  { provinceId: 90, provinceName: "สงขลา", provinceShortName: "สข" },
];
const CATEGORIES = [
  { categoryId: "FEL", categoryName: "Fleet Lite", config: { chunk_size: 500, limit_location: 1000, maxback: 7, safety_time: 60 }, updatedAt: "2026-11-01 09:00:00" },
  { categoryId: "FEP", categoryName: "Fleet Pro", config: { chunk_size: 300, limit_location: 800, maxback: 3, safety_time: 30 }, updatedAt: "2026-11-15 14:30:00" },
];
const MODELS = [
  { categoryId: "FEL", gpsDltModelId: "DLT-HERO4G", gpsModelCode: 101, gpsModelName: "FE-HERO(4G)" },
  { categoryId: "FEL", gpsDltModelId: "DLT-LITE", gpsModelCode: 102, gpsModelName: "FE-LITE" },
  { categoryId: "FEL", gpsDltModelId: "DLT-PRO", gpsModelCode: 103, gpsModelName: "FE-PRO" },
  { categoryId: "FEP", gpsDltModelId: "DLT-X1", gpsModelCode: 201, gpsModelName: "FP-X1" },
];
/**
 * The destinations, as on the Assign Destination screen.
 * kind: api = register + remove API · reg = register, REMOVE only stops sending · none = OPEN / CLOSE.
 * models: GPS model codes in ProxyDeviceType; left out = every model.
 */
const PROXY_DEFS: { proxyCode: string; kind: "api" | "reg" | "none"; lines: string[]; models?: number[] }[] = [
  { proxyCode: "ACC", kind: "none", lines: ["location"] },
  { proxyCode: "CP", kind: "none", lines: ["location"] },
  { proxyCode: "DIW", kind: "none", lines: ["location"] },
  { proxyCode: "DLT", kind: "none", lines: ["location"] },
  { proxyCode: "DTC", kind: "none", lines: ["gps-realtime", "gps-realtime-event"] },
  { proxyCode: "IEAT", kind: "api", lines: ["location"] },
  { proxyCode: "ILMS", kind: "api", lines: ["location"], models: [102, 103] },
  { proxyCode: "LCC", kind: "reg", lines: ["location"] },
  { proxyCode: "NOSTRA", kind: "reg", lines: ["location"] },
  { proxyCode: "NYT", kind: "none", lines: ["location"] },
  { proxyCode: "SCCC", kind: "reg", lines: ["location"] },
  // Not FE-PRO, so Duplicate to the new box 1572 skips it
  { proxyCode: "SCGJWD", kind: "none", lines: ["location", "event", "telematics"], models: [101, 102, 201] },
  { proxyCode: "TDEM", kind: "none", lines: ["location"] },
  { proxyCode: "TDG", kind: "reg", lines: ["location"] },
  { proxyCode: "TTT", kind: "none", lines: ["location"], models: [201] },
];
const PROXIES = PROXY_DEFS.map((p) => p.proxyCode);
const LINES = PROXY_DEFS.flatMap((p) => p.lines.map((tmType) => ({ proxyCode: p.proxyCode, tmType, name: `${p.proxyCode} ${tmType}` }))).map(
  (l, i) => ({ tmId: i + 1, ...l }),
);
const REGISTER_PROXIES = new Set(PROXY_DEFS.filter((p) => p.kind !== "none").map((p) => p.proxyCode));
const proxyDef = (proxyCode: string) => PROXY_DEFS.find((p) => p.proxyCode === proxyCode);
const proxyModels = (proxyCode: string) => {
  const codes = proxyDef(proxyCode)?.models;
  return MODELS.filter((m) => !codes || codes.includes(m.gpsModelCode));
};
/** Register form defaults from the destination config; null = no fields, the system builds all the data */
const REGISTER_DEFAULTS: Record<string, Record<string, string> | null> = {
  IEAT: { vehicle_type: "HINO", vehicle_register_type: "2110", card_reader: "1" },
  ILMS: { vehicle_type: "HINO", vehicle_register_type: "", card_reader: "1" },
  LCC: {
    gps_phone: "0944571485", carrier_name: "บริษัท โมบายอินโนเวชัน จำกัด",
    gps_have_mic: "Y", mileage: "0", speed_limit: "0", fuel_tank_size: "0",
  },
  NOSTRA: null,
  SCCC: null,
  TDG: {
    device_phone_no: "0617129530", company_name: "บริษัท เพื่อนเพชร จำกัด", fleet_name: "MAKRO", vehicle_type_of_law: "1",
    is_mic: "Y", is_temp: "N", mileage: "0", speed_limit: "0", fuel_tank_size: "0",
  },
};
const REGISTER_REQUIRED: Record<string, string[]> = {
  ILMS: ["vehicle_type"],
  LCC: ["gps_phone", "carrier_name"],
  TDG: ["device_phone_no", "company_name"],
};
/** What the system builds from master for each destination, as in the design's register dialogs */
function registerSystem(proxyCode: string, d: { serialNo: string; plateNo: string; provinceCode: number; provinceShortName: string; chassis: string; categoryId: string; deviceId: string }) {
  const unitId = `015001900000${d.serialNo}`;
  const digits = d.plateNo.replace(/\D/g, "");
  const province = String(100 + d.provinceCode);
  const boxId = `${d.categoryId}${d.deviceId}`;
  return ({
    IEAT: { unit_id: unitId, vender_id: "0015", vehicle_id: digits, vehicle_chassis_no: d.chassis, province_code: province },
    ILMS: { unit_id: unitId, vendor_id: "15", vehicle_id: `0${digits}`, vehicle_chassis_no: d.chassis, province_code: province },
    LCC: { gps_vendor_code: "28", vehicle_plate: `${d.plateNo}/${d.provinceShortName}`, chassis_no: d.chassis, box_id: boxId, gps_imei: d.serialNo },
    NOSTRA: { vender_id: "15", unit_id: unitId, vehicle_id: digits, province_code: province },
    SCCC: { vender_id: "1", unit_id: d.serialNo, vehicle_id: `${d.provinceShortName}${digits}` },
    TDG: {
      unit_id: boxId, licenseplate: `${d.plateNo}|${d.provinceShortName}`, license_province: province, chassis: d.chassis,
      imei: d.serialNo, vehicle_name: d.serialNo, vn_no: d.serialNo, gps_vendor_id: "109",
    },
  } as Record<string, Record<string, string>>)[proxyCode] ?? null;
}
const DRIVERS = [
  { driver_title: "นาย", driver_first_name: "สมชาย", driver_surname: "ใจดี", driver_personal_card_id: "3100700123456" },
  { driver_title: "นาง", driver_first_name: "สมหญิง", driver_surname: "รักงาน", driver_personal_card_id: "3101200654321" },
  { driver_title: "นาย", driver_first_name: "ประเสริฐ", driver_surname: "มั่นคง", driver_personal_card_id: "3120100777888" },
];

const devices = Array.from({ length: 40 }, (_, i) => {
  const model = MODELS[i % MODELS.length];
  const prov = pick(PROVINCES);
  const mId = 1001 + i;
  return {
    GPSModelCode: model.gpsModelCode,
    GPSModelName: model.gpsModelName,
    accountId: `ACC${100 + (i % 7)}`,
    categoryId: model.categoryId,
    chassis: `MR0${int(1000000, 9999999)}`,
    createdAt: fmt(now().subtract(int(30, 400), "day")),
    deleted: i % 13 === 12,
    deviceId: `DEV${String(mId).padStart(6, "0")}`,
    gpsDltModelId: model.gpsDltModelId,
    imeiNo: `86${int(1000000, 9999999)}${int(100000, 999999)}`,
    mId,
    plateNo: i % 11 === 10 ? "" : `${pick(["1กข", "2ฒค", "70-", "83-"])}${int(1000, 9999)}`,
    provinceCode: prov.provinceId,
    provinceName: prov.provinceName,
    provinceShortName: prov.provinceShortName,
    serialNo: `SN${model.categoryId}${String(mId).padStart(6, "0")}`,
    updatedAt: fmt(now().subtract(int(0, 30), "day")),
  };
});
// The boxes from the Assign Destination design: 1520 sends to 6 destinations, 1572 is the new box for Duplicate
// Added after the random devices so the seeded data above stays the same
PROVINCES.push(
  { provinceId: 21, provinceName: "ระยอง", provinceShortName: "รย" },
  { provinceId: 13, provinceName: "ปทุมธานี", provinceShortName: "ปท" },
);
type ShowcaseExtra = Partial<{ plateNo: string; provinceId: number; chassis: string; accountId: string; deleted: boolean }>;
const showcase = (mId: number, serialNo: string, deviceId: string, model: (typeof MODELS)[number], x: ShowcaseExtra = {}) => {
  const prov = PROVINCES.find((p) => p.provinceId === (x.provinceId ?? 20))!;
  const fep = model.categoryId === "FEP";
  return {
    GPSModelCode: model.gpsModelCode,
    GPSModelName: model.gpsModelName,
    accountId: fep ? "" : (x.accountId ?? "ACC100"),
    categoryId: model.categoryId,
    chassis: x.chassis ?? "MRHGM6640LP012345",
    createdAt: fmt(now().subtract(200, "day")),
    deleted: x.deleted ?? false,
    deviceId: fep ? "" : deviceId,
    gpsDltModelId: model.gpsDltModelId,
    imeiNo: serialNo,
    mId,
    plateNo: x.plateNo ?? "70-1234",
    provinceCode: prov.provinceId,
    provinceName: prov.provinceName,
    provinceShortName: prov.provinceShortName,
    serialNo,
    updatedAt: fmt(now().subtract(2, "day")),
  };
};
// The boxes from the Assign Destination design: 1520 sends to 6 destinations, 1572 is the new box for Duplicate.
// The rest are the Master design's rows (Main.dc.html).
devices.push(
  showcase(1520, "860123456789012", "30530364", MODELS[0]),
  showcase(1572, "860999888777666", "30530999", MODELS[2]),
  showcase(1521, "860123456789013", "truck02", MODELS[1], { plateNo: "71-5521", provinceId: 21, chassis: "" }),
  showcase(1534, "3510084471", "", MODELS[3], { plateNo: "82-0917", provinceId: 10, chassis: "" }),
  showcase(1560, "860999888777000", "truck09", MODELS[0], { plateNo: "70-4521", chassis: "" }),
  showcase(1488, "860123456780001", "truck00", MODELS[0], { plateNo: "70-1100", chassis: "", deleted: true }),
  showcase(1551, "3510084490", "", MODELS[3], { plateNo: "83-4410", provinceId: 13, chassis: "" }),
);
const SHOWCASE_SENDS: Record<number, string[]> = {
  1520: ["ACC", "DTC", "IEAT", "LCC", "NOSTRA", "SCGJWD"],
  1572: [],
  1521: ["ACC", "DTC"],
  1534: ["SCGJWD", "TTT"],
  1560: [],
  1551: ["SCGJWD", "TTT"],
};
/** Boxes the providers have that master doesn't yet (Master › Add shows them as ใหม่) */
const PROVIDER_ONLY: Record<string, { serialNumber: string; accountID?: string; deviceID?: string; dltPlateNo?: string; chassisNo?: string }[]> = {
  FEL: [
    { serialNumber: "860555444333222", accountID: "mi", deviceID: "truck07", dltPlateNo: "71-2288", chassisNo: "MRHGM6640LP099881" },
    { serialNumber: "860777000111222", accountID: "mi", deviceID: "truck08", dltPlateNo: "", chassisNo: "" },
  ],
  FEP: [{ serialNumber: "3510084512" }, { serialNumber: "3510084533" }],
};
const live = () => devices.filter((d) => !d.deleted);
const proxyList = () =>
  live().map((d) => ({ categoryId: d.categoryId, gpsModelName: d.GPSModelName, mId: d.mId, plateNo: d.plateNo, serialNo: d.serialNo }));
const CUSTOMERS = ["บริษัท ขนส่งดี จำกัด", "หจก. รถทัวร์สยาม", "บริษัท โลจิสติกส์ไทย จำกัด"];
const customer = (mId: number) => CUSTOMERS[mId % CUSTOMERS.length];
/** Device × line sending, fixed per device at start; assign / register change it */
const sends = live().flatMap((d) =>
  LINES.filter((l) =>
    SHOWCASE_SENDS[d.mId]
      ? SHOWCASE_SENDS[d.mId].includes(l.proxyCode)
      : (d.mId * 7 + l.tmId) % 4 === 0 && proxyModels(l.proxyCode).some((m) => m.gpsModelCode === d.GPSModelCode),
  ).map((l) => ({ d, l })),
);
/** Number of destinations (proxies) each device sends to */
function destinationCounts() {
  const by: Record<number, Set<string>> = {};
  for (const { d, l } of sends) (by[d.mId] ??= new Set()).add(l.proxyCode);
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.size]));
}
function setSending(mId: number, proxyCode: string, on: boolean) {
  const d = devices.find((x) => x.mId === mId);
  if (!d) return;
  for (let i = sends.length - 1; i >= 0; i--) {
    if (sends[i].d.mId === mId && sends[i].l.proxyCode === proxyCode) sends.splice(i, 1);
  }
  if (on) LINES.filter((l) => l.proxyCode === proxyCode).forEach((l) => sends.push({ d, l }));
}
const destinations = LINES.map((l) => ({
  lastsentAt: fmt(now().subtract(int(0, 40), "minute")),
  name: l.name,
  proxyCode: l.proxyCode,
  tmId: l.tmId,
  tmType: l.tmType,
}));

// ---------- menus ----------
const PERMS = ["VIEW", "EXPORT", "CREATE", "UPDATE", "DELETE"].map((c, i) => ({
  permission_code: c,
  permission_id: i + 1,
  permission_name: c[0] + c.slice(1).toLowerCase(),
}));
const GROUPS: [string, string][] = [
  ["DASHBOARD", "DASHBOARD_"],
  ["MONITORING", "MONITORING_"],
  ["DEVICE_MANAGEMENT", "DEVICE_"],
  ["PROXY", "PROXY_"],
  ["USER_MANAGEMENT", "USER_"],
  ["SYSTEM_MONITOR", "SYSTEM_MONITOR_"],
  ["SYSTEM_CONFIG", "SYSTEM_CONFIG_"],
  ["ACCOUNT", "ACCOUNT_"],
];
const menus = GROUPS.map(([code, prefix], gi) => {
  const id = (gi + 1) * 100;
  return {
    menu_id: id,
    menu_code: code,
    parent_menu_id: null,
    sort_order: gi + 1,
    children: pages
      .filter((p) => p.code.startsWith(prefix) && !(prefix === "SYSTEM_" && p.code.startsWith("SYSTEM_MONITOR_")))
      .map((p, i) => ({ menu_id: id + i + 1, menu_code: p.code, parent_menu_id: id, route: p.path, sort_order: i + 1, permissions: PERMS })),
  };
});

// ---------- users ----------
const ROLE_LIST = [
  { role_id: 1, code: "SUPER_ADMIN", name: "Super Admin", role_level: 1 },
  { role_id: 2, code: "ADMIN", name: "Administrator", role_level: 2 },
  { role_id: 3, code: "OPERATOR", name: "Operator", role_level: 3 },
  { role_id: 4, code: "VIEWER", name: "Viewer", role_level: 4 },
];
let nextUserId = 10;
const users = [
  ["somchai", "สมชาย ใจดี", "ADMIN", "ACTIVE"],
  ["somying", "สมหญิง รักงาน", "OPERATOR", "ACTIVE"],
  ["prasert", "ประเสริฐ มั่นคง", "OPERATOR", "INACTIVE"],
  ["viewer01", "Viewer One", "VIEWER", "ACTIVE"],
].map(([username, full_name, role, status], i) => ({
  user_id: i + 2,
  username,
  full_name,
  email: `${username}@example.com`,
  status,
  roles: [role],
  role_level: ROLE_LIST.find((r) => r.code === role)!.role_level,
  must_change_password: i === 3,
  last_login_at: i === 2 ? null : fmt(now().subtract(int(1, 5000), "minute")),
}));
// ---------- role permissions (Roles & Permissions design) ----------
const permId = (code: string) => PERMS.find((x) => x.permission_code === code)!.permission_id;
const ids = (...codes: string[]) => codes.map(permId);
/** Permissions a menu offers, by menu code (as in the design's mock) */
function availableOf(code: string) {
  if (code === "DEVICE_MASTER") return ids("VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT");
  if (code === "PROXY_ASSIGN_DESTINATION") return ids("VIEW", "CREATE", "UPDATE", "DELETE");
  if (/^(USER_CHANGE_PASSWORD|USER_ROLES_PERMISSIONS|ACCOUNT_|SYSTEM_CONFIG_)/.test(code)) return ids("VIEW", "UPDATE");
  if (code === "MONITORING_DEVICE_DATA_TRANSMISSION" || code === "PROXY_SUPPORT" || code === "DASHBOARD_HOME") return ids("VIEW");
  if (/^(MONITORING_|DEVICE_PROVIDER|PROXY_DEVICE_REGISTRATION|SYSTEM_MONITOR_AUDIT)/.test(code)) return ids("VIEW", "EXPORT");
  return ids("VIEW");
}
/** Menus only some roles may get (null = any role) */
function allowedRolesOf(code: string) {
  if (code === "USER_REGISTER" || code === "USER_ROLES_PERMISSIONS" || code.startsWith("SYSTEM_CONFIG_")) return ["SUPER_ADMIN"];
  if (code.startsWith("SYSTEM_MONITOR_")) return ["SUPER_ADMIN", "ADMIN"];
  return null;
}
/** Current grants: role_id → menu_code → permission_ids (seeded like role_permissions_seed.sql) */
const rolePerms: Record<string, Record<string, number[]>> = {};
for (const r of ROLE_LIST.slice(1)) {
  const grants: Record<string, number[]> = {};
  for (const g of menus) for (const m of g.children) {
    const avail = availableOf(m.menu_code);
    const allowed = allowedRolesOf(m.menu_code);
    if (allowed && !allowed.includes(r.code)) continue;
    let give = avail.filter((x) => x === permId("VIEW") || x === permId("EXPORT"));
    if (m.menu_code === "USER_CHANGE_PASSWORD" && r.code === "VIEWER") give = [];
    if (r.code !== "VIEWER" && (m.menu_code === "DEVICE_MASTER" || m.menu_code === "PROXY_ASSIGN_DESTINATION")) give = avail;
    if (m.menu_code.startsWith("ACCOUNT_") || (r.code === "ADMIN" && m.menu_code === "USER_CHANGE_PASSWORD")) give = avail;
    if (give.length) grants[m.menu_code] = give;
  }
  rolePerms[r.role_id] = grants;
}
function rolePermissions(roleId: string) {
  const role = ROLE_LIST.find((r) => String(r.role_id) === roleId);
  if (!role || role.code === "SUPER_ADMIN") return null;
  const grants = rolePerms[roleId] ?? {};
  const rows = menus.flatMap((g) => [
    { menu_id: g.menu_id, parent_menu_id: null, menu_code: g.menu_code, sort_order: g.sort_order, available: [] as number[], granted: [] as number[], allowed_roles: null as string[] | null },
    ...g.children.map((m) => ({
      menu_id: m.menu_id,
      parent_menu_id: g.menu_id,
      menu_code: m.menu_code,
      sort_order: m.sort_order,
      available: availableOf(m.menu_code),
      granted: grants[m.menu_code] ?? [],
      allowed_roles: allowedRolesOf(m.menu_code),
    })),
  ]);
  return { permissions: [...PERMS].sort((a, b) => ORDER.indexOf(a.permission_code) - ORDER.indexOf(b.permission_code)), menus: rows };
}
const ORDER = ["VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT"];

// ---------- generators ----------
function deviceLastStatus() {
  const onlineMinutes = 10;
  const rows = live().map((d, i) => {
    const never = i % 17 === 16;
    const age = never ? 0 : rand() < 0.75 ? int(5, 500) : int(700, 90000);
    const rec = now().subtract(age, "second");
    const drv = pick(DRIVERS);
    return {
      additionalStatus: "",
      ageSec: never ? null : age,
      categoryId: d.categoryId,
      createdAt: d.createdAt,
      customerName: customer(d.mId),
      deviceId: d.deviceId,
      diffMISec: rand() < 0.15 ? int(120, 900) : int(0, 10),
      diffProviderSec: rand() < 0.1 ? -int(120, 900) : int(0, 10),
      driveInfo: `${drv.driver_title}${drv.driver_first_name} ${drv.driver_surname}`,
      engineOffTime: fmt(rec.subtract(int(10, 300), "minute")),
      engineStatus: rand() < 0.6,
      eventTime: never ? "" : fmt(rec),
      generateTime: never ? "" : fmt(rec),
      gpsModelName: d.GPSModelName,
      latitude: 13.7 + rand() * 2,
      longitude: 100.4 + rand() * 1.5,
      mId: d.mId,
      phoneNo: `08${int(10000000, 99999999)}`,
      plateNo: d.plateNo,
      provinceName: d.provinceName,
      receiveTime: never ? "" : fmt(rec.add(int(1, 30), "second")),
      recordNo: int(1, 99999),
      recordTime: never ? "" : fmt(rec),
      recordTimeMI: never ? "" : fmt(rec),
      recordTimeProvider: never ? "" : fmt(rec),
      serialNo: d.serialNo,
      status: never ? "NEVER" : age <= onlineMinutes * 60 ? "ONLINE" : "OFFLINE",
      swipeTime: fmt(rec.subtract(int(1, 8), "hour")),
      swipeType: pick([1, 2]),
      updatedAt: fmt(now()),
    };
  });
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  return {
    success: true,
    code: "SUCCESS",
    message: "OK",
    count: rows.length,
    data: rows,
    summary: {
      total: rows.length,
      online: count("ONLINE"),
      offline: count("OFFLINE"),
      never: count("NEVER"),
      mismatchMI: rows.filter((r) => Math.abs(r.diffMISec) > 60).length,
      mismatchProvider: rows.filter((r) => Math.abs(r.diffProviderSec) > 60).length,
      mismatchSec: 60,
      onlineMinutes,
    },
    ref: { at: fmt(now().subtract(42, "second")), ageSec: 42, ttlSec: 300 },
  };
}

function proxyLastStatus(body: any) {
  const lagMinutes = 15;
  const rows = sends
    .filter(({ l }) => (!body?.proxycode || l.proxyCode === body.proxycode) && (!body?.tmId || l.tmId === body.tmId))
    .map(({ d, l }, i) => {
      const rec = now().subtract(int(5, 600), "second");
      const r = rand();
      const status = r < 0.6 ? "SENT" : r < 0.72 ? "PENDING" : r < 0.84 ? "LAG" : r < 0.94 ? "FAILED" : "NEVER";
      const lagSec = status === "SENT" ? 0 : status === "PENDING" ? int(30, 800) : status === "LAG" ? int(900, 7200) : null;
      const sent = status === "NEVER" ? "" : fmt(rec.subtract(lagSec ?? 0, "second"));
      return {
        categoryId: d.categoryId,
        createdAt: d.createdAt,
        deleted: false,
        derivedId: 50000 + i,
        deviceId: d.deviceId,
        gpsModelName: d.GPSModelName,
        mId: d.mId,
        plateNo: d.plateNo,
        proxyCode: l.proxyCode,
        recordTime: fmt(rec),
        sentMsgReply: status === "FAILED" ? '{"error":"timeout"}' : status === "NEVER" ? "" : '{"result":"ok"}',
        sentStatus: status === "FAILED" ? 2 : status === "NEVER" ? 0 : 1,
        sentTime: sent,
        serialNo: d.serialNo,
        tlId: 90000 + i,
        tmId: l.tmId,
        updatedAt: fmt(now()),
        provinceName: d.provinceName,
        customerName: customer(d.mId),
        typeLocation: l.tmType === "event" ? "event" : "location",
        tmType: l.tmType,
        status,
        lagSec,
      };
    });
  const c = (s: string) => rows.filter((r) => r.status === s).length;
  return {
    ...ok(rows),
    summary: { total: rows.length, sent: c("SENT"), pending: c("PENDING"), lag: c("LAG"), failed: c("FAILED"), never: c("NEVER"), lagMinutes },
  };
}

/** Timestamps from `start` to `end` (newest first), at most `max` */
function timeline(start: string, end: string, stepSec: number, max: number) {
  let t = dayjs(end);
  const s = dayjs(start);
  const out: Dayjs[] = [];
  if (!t.isValid() || !s.isValid()) return out;
  if (t.isAfter(now())) t = now();
  while (!t.isBefore(s) && out.length < max) {
    out.push(t);
    t = t.subtract(stepSec + int(-stepSec / 3, stepSec / 3), "second");
  }
  return out;
}

function proxyHistory(body: any) {
  const d = devices.find((x) => x.mId === Number(body?.mId)) ?? devices[0];
  const l = LINES.find((x) => x.tmId === Number(body?.tmId)) ?? LINES[0];
  return timeline(body?.start, body?.end, 60, 400).map((rec, i) => {
    const r = rand();
    const sentStatus = r < 0.85 ? 1 : r < 0.95 ? 2 : 0;
    const delaySec = sentStatus === 0 ? null : rand() < 0.8 ? int(2, 60) : int(300, 2400);
    const drv = pick(DRIVERS);
    return {
      CreatedAt: fmt(rec),
      categoryId: d.categoryId,
      derivedId: 70000 + i,
      gpsModel: d.GPSModelName,
      locationJson: { lat: 13.7 + rand(), lon: 100.5 + rand(), speed: int(0, 110), driverId: drv.driver_personal_card_id },
      mId: d.mId,
      plateNo: d.plateNo,
      proxyCode: l.proxyCode,
      receiveTime: fmt(rec.add(recvDelaySec(), "second")),
      recordTime: fmt(rec),
      sentMsgReply: sentStatus === 2 ? '{"error":"HTTP 500"}' : sentStatus === 1 ? '{"result":"ok"}' : "",
      sentStatus,
      sentTime: delaySec == null ? "" : fmt(rec.add(delaySec, "second")),
      serialNo: d.serialNo,
      tl_Id: 80000 + i,
      tmId: l.tmId,
      tmType: l.tmType,
      typeLocation: l.tmType === "event" ? "event" : "location",
      delaySec,
      driverId: drv.driver_personal_card_id,
    };
  });
}

function dltHistory(body: any) {
  const d = devices.find((x) => x.mId === Number(body?.mId)) ?? devices[0];
  let rows = timeline(body?.start, body?.end, 30, 3000).map((rec, i) => {
    const r = rand();
    const sentStatus = r < 0.88 ? 1 : r < 0.95 ? 2 : 0;
    return {
      alt: int(0, 300),
      categoryId: d.categoryId,
      course: int(0, 359),
      createdAt: fmt(rec),
      derivedId: 60000 + i,
      driverId: pick(DRIVERS).driver_personal_card_id,
      engineStatus: rand() < 0.8 ? 1 : 0,
      extPower: int(110, 140) / 10,
      extPowerStatus: 1,
      fix: rand() < 0.95 ? 1 : 0,
      gpsModel: d.GPSModelName,
      gsmCell: int(1000, 9999),
      gsmLoc: int(100, 999),
      gsmRssi: int(5, 31),
      hdop: int(5, 30) / 10,
      highAccCount: int(0, 2),
      highDecCount: int(0, 2),
      jammer: 0,
      lat: 13.7 + rand(),
      license: d.plateNo,
      lon: 100.5 + rand(),
      mId: d.mId,
      maxSpeed: int(40, 120),
      mileage: int(10000, 300000),
      numSats: int(4, 14),
      overSpeedCount: rand() < 0.1 ? 1 : 0,
      plateNo: d.plateNo,
      proxyCode: "DLT",
      receiveTime: fmt(rec.add(recvDelaySec(), "second")),
      recordTime: fmt(rec),
      recvUtcTs: rec.toISOString(),
      sentStatus,
      sentTime: sentStatus === 0 ? "" : fmt(rec.add(int(2, 90), "second")),
      serialNo: d.serialNo,
      speed: int(0, 110),
      tmId: 1,
      typeLocation: "location",
      unitId: d.deviceId,
      utcTs: rec.toISOString(),
    };
  });
  const summary = {
    sent: rows.filter((r) => r.sentStatus === 1).length,
    failed: rows.filter((r) => r.sentStatus === 2).length,
    notSent: rows.filter((r) => r.sentStatus === 0).length,
  };
  if (body?.order === "asc") rows = rows.reverse();
  return ok({ ...paged(rows, body?.page, body?.pageSize), summary });
}

const TYPES = ["location", "location", "location", "engine_on", "engine_off", "idle", "over_speed", "harsh_brake", "card_swipe", "swipe_out"];
function gpsHistory(body: any) {
  const fel = body?.categoryId !== "FEP";
  const items = timeline(body?.start, body?.end, 45, 2000).map((rec, i) => {
    const type = pick(TYPES);
    const drv = pick(DRIVERS);
    return {
      record_no: 100000 - i,
      recordTime: fmt(rec),
      receiveTime: fmt(rec.add(recvDelaySec(), "second")),
      lat: +(13.7 + rand()).toFixed(6),
      lon: +(100.5 + rand()).toFixed(6),
      speed: type === "idle" || type === "engine_off" ? 0 : int(0, 120),
      engine_status: type === "engine_off" ? 0 : 1,
      mileage: int(10000, 300000),
      type_data: type,
      event_code: int(1, 40),
      ...(fel && /card|swipe/.test(type)
        ? { ...drv, driver_card_expires: "2029-06-30", ClassNumberChar: "ท.2", track3: "" }
        : {}),
    };
  });
  return ok({ category_id: body?.categoryId ?? "FEL", items, total: items.length });
}

function dashboard() {
  const st = deviceLastStatus().summary;
  const dests = LINES.flatMap((l) =>
    CATEGORIES.map((c) => {
      const r = rand();
      const alertStatus = r < 0.15 ? "ALERT" : r < 0.35 ? "WAIT" : "OK";
      const success = alertStatus === "ALERT" ? int(40, 300) : alertStatus === "WAIT" ? int(10, 30) : int(0, 5);
      return {
        alertStatus,
        proxyCode: l.proxyCode,
        tmId: l.tmId,
        tmType: l.tmType,
        categoryId: c.categoryId,
        vehicleCount: sends.filter((s) => s.l.tmId === l.tmId && s.d.categoryId === c.categoryId).length,
        lastSuccessTime: fmt(now().subtract(success, "minute")),
        successDiffM: success,
        recordDiffM: int(0, 15),
      };
    }),
  ).sort((a, b) => ["ALERT", "WAIT", "OK"].indexOf(a.alertStatus) - ["ALERT", "WAIT", "OK"].indexOf(b.alertStatus));
  const modelStats = (cat?: string) =>
    MODELS.filter((m) => !cat || m.categoryId === cat).map((m) => {
      const total = live().filter((d) => d.GPSModelCode === m.gpsModelCode).length;
      const online = Math.round(total * 0.7);
      return { categoryId: m.categoryId, model: m.gpsModelName, total, online, offline: total - online };
    });
  const generators = CATEGORIES.map((c, i) => {
    const models = modelStats(c.categoryId);
    const devicesN = models.reduce((a, m) => a + m.total, 0);
    const online = models.reduce((a, m) => a + m.online, 0);
    return {
      categoryId: c.categoryId,
      maxRecordTime: now().subtract(i ? 25 : 1, "minute").format("YYYY-MM-DD HH:mm:ss.SSS"),
      agoMinute: i ? 25 : 1,
      needAlert: i === 1,
      devices: devicesN,
      online,
      offline: devicesN - online,
      models,
    };
  });
  const c = (s: string) => dests.filter((d) => d.alertStatus === s).length;
  const apps = [
    { appId: "proxy-b", appName: "Proxy B Sender", health: "ERROR", healthNote: "connection refused", lastStatus: "ERROR", agoSec: 320 },
    { appId: "gen-fep", appName: "FEP Generator", health: "STALE", healthNote: "no heartbeat", lastStatus: "RUNNING", agoSec: 1500 },
  ];
  const summary = {
    destinations: dests.length,
    alert: c("ALERT"),
    wait: c("WAIT"),
    ok: c("OK"),
    devices: st.total,
    online: st.online,
    offline: st.offline + st.never,
    genAlert: generators.filter((g) => g.needAlert).length,
    appProblems: apps.length,
    problems: 0,
  };
  summary.problems = summary.alert + summary.wait + summary.genAlert + summary.appProblems;
  return ok({
    summary,
    onlineMinutes: 10,
    generators,
    destinations: dests,
    proxyCodes: PROXIES,
    apps: { problems: apps, total: 8 },
  });
}

function destinationInfo(mId: number) {
  const d = devices.find((x) => x.mId === mId);
  if (!d) return fail(404, "Device not found");
  const supported = PROXIES.map((proxyCode) => {
    const lines = LINES.filter((l) => l.proxyCode === proxyCode).map((l) => ({
      tmId: l.tmId,
      tmType: l.tmType,
      description: l.name,
      sending: sends.some((s) => s.d.mId === mId && s.l.tmId === l.tmId),
    }));
    const sending = lines.some((l) => l.sending);
    const requireRegister = REGISTER_PROXIES.has(proxyCode);
    const registered = requireRegister && registrations.some((r) => r.mId === mId && r.proxyCode === proxyCode);
    const models = proxyModels(proxyCode);
    return {
      proxyCode,
      supported: models.some((m) => m.gpsModelCode === d.GPSModelCode),
      supportedModels: models.map((m) => m.gpsModelName),
      sending,
      partial: sending && !lines.every((l) => l.sending),
      lines,
      requireRegister,
      registered,
      registeredAt: registered ? fmt(now().subtract(3, "day")) : null,
      nextAction: requireRegister ? (registered ? "UPDATE" : "ADD") : "",
      canAdd: requireRegister && !registered,
      canUpdate: registered,
      canRemove: registered,
    };
  });
  return ok({
    device: d,
    supported,
    supportedCount: supported.filter((s) => s.supported).length,
    sendingCount: supported.filter((s) => s.sending).length,
  });
}

const registration = (
  d: (typeof devices)[number],
  proxyCode: string,
  payload: Record<string, unknown>,
  lastAction: string,
  at: Dayjs,
  updatedAt = at,
) => ({
  mId: d.mId,
  serialNo: d.serialNo,
  plateNo: d.plateNo || null,
  deviceId: d.deviceId,
  imeiNo: d.imeiNo,
  categoryId: d.categoryId,
  proxyCode,
  regRef: `REF-${d.mId}`,
  lastAction,
  payload,
  response: { status: "ok", ref: `REF-${d.mId}` },
  registeredAt: fmt(at),
  registeredBy: "somchai",
  updatedAt: fmt(updatedAt),
  updatedBy: "somying",
});
const REG_CODES = [...REGISTER_PROXIES];
const registrations = live()
  .filter((d) => !SHOWCASE_SENDS[d.mId])
  .slice(0, 18)
  .map((d, i) => {
    const at = now().subtract(int(1, 60), "day");
    const payload = { serialNo: d.serialNo, plateNo: d.plateNo, province: d.provinceName, vehicleType: "รถบรรทุก" };
    return registration(d, REG_CODES[i % REG_CODES.length], payload, i % 3 ? "ADD" : "UPDATE", at, at.add(int(0, 10), "day"));
  });
{
  // What box 1520 registered, as in the design's register dialogs
  const d = devices.find((x) => x.mId === 1520)!;
  const unitId = `015001900000${d.serialNo}`;
  const at = now().subtract(30, "day");
  registrations.push(
    registration(d, "IEAT", {
      unit_id: unitId, vender_id: "0015", vehicle_id: "701234", vehicle_chassis_no: d.chassis, province_code: "120",
    }, "ADD", at),
    registration(d, "LCC", {
      gps_vendor_code: "28", vehicle_plate: "70-1234/ชบ", chassis_no: d.chassis, box_id: `FEL${d.deviceId}`, gps_imei: d.serialNo,
      gps_phone: "0944571485", carrier_name: "บริษัท โมบายอินโนเวชัน จำกัด", gps_have_mic: "Y", mileage: "0", speed_limit: "0", fuel_tank_size: "0",
    }, "UPDATE", at, at.add(10, "day")),
    registration(d, "NOSTRA", { vender_id: "15", unit_id: unitId, vehicle_id: "701234", province_code: "120" }, "ADD", at),
  );
}

const regLogs = Array.from({ length: 120 }, (_, i) => {
  const d = pick(live());
  const result = rand() < 0.8 ? "SUCCESS" : "FAILED";
  return {
    logId: 5000 - i,
    mId: d.mId,
    serialNo: d.serialNo,
    deviceId: d.deviceId,
    imeiNo: d.imeiNo,
    plateNo: d.plateNo || null,
    proxyCode: pick(REG_CODES),
    action: pick(["ADD", "UPDATE", "REMOVE"]),
    result,
    httpStatus: result === "SUCCESS" ? 200 : pick([400, 500, null]),
    errorMessage: result === "SUCCESS" ? null : pick(["timeout", "invalid plate", "duplicate device"]),
    payload: { serialNo: d.serialNo, plateNo: d.plateNo },
    response: result === "SUCCESS" ? { status: "ok" } : { error: "rejected" },
    createdAt: fmt(now().subtract(i * 6 + int(0, 5), "hour")),
    createdBy: pick(["somchai", "somying"]),
  };
});

function transmission(serials: string[]) {
  return ok({
    devices: (serials ?? []).map((sn) => {
      const d = devices.find((x) => x.serialNo.toLowerCase() === String(sn).trim().toLowerCase());
      if (!d)
        return { GPSModelName: null, driveInfo: null, engineOffTime: null, found: false, mId: null, plateNo: null, provinceName: null, proxy: null, recordTime: null, serialNo: sn, swipeTime: null, swipeType: null };
      const rec = now().subtract(int(5, 900), "second");
      return {
        GPSModelName: d.GPSModelName,
        driveInfo: "นายสมชาย ใจดี",
        engineOffTime: fmt(rec.subtract(2, "hour")),
        found: true,
        mId: d.mId,
        plateNo: d.plateNo,
        provinceName: d.provinceName,
        recordTime: fmt(rec),
        serialNo: d.serialNo,
        swipeTime: fmt(rec.subtract(5, "hour")),
        swipeType: 1,
        proxy: sends
          .filter((s) => s.d.mId === d.mId)
          .map(({ l }) => {
            const status = pick(["SENT", "SENT", "SENT", "WAIT", "LAG", "FAIL", "NEVER"]);
            const lag = status === "WAIT" ? int(30, 800) : status === "LAG" ? int(900, 5000) : 0;
            return {
              proxyCode: l.proxyCode,
              proxyName: l.name,
              tmId: l.tmId,
              tmType: l.tmType,
              typeLocation: l.tmType === "event" ? "event" : "location",
              recordTime: fmt(rec),
              sentTime: status === "NEVER" ? "" : fmt(rec.subtract(lag, "second")),
              sentStatus: status === "FAIL" ? 2 : status === "NEVER" ? 0 : 1,
              sentMsgReply: status === "FAIL" ? '{"error":"timeout"}' : "",
              status,
              lagSec: l.tmType === "location" ? lag : null,
            };
          }),
      };
    }),
  });
}

// ---------- routes ----------
const routes: [string, RegExp, Handler][] = [
  ["POST", /^\/auth\/login$/, ({ body }) => {
    if (!body?.username || !body?.password) return fail(401, "Invalid username or password");
    return ok({
      access_token: "mock-access",
      refresh_token: "mock-refresh",
      full_name: "Mock Super Admin",
      roles: ["SUPER_ADMIN"],
      user_id: 1,
      username: body.username,
    });
  }],
  ["POST", /^\/auth\/refresh$/, () => ok({ access_token: "mock-access", refresh_token: "mock-refresh" })],
  ["POST", /^\/auth\/logout$/, () => msg()],
  ["POST", /^\/auth\/change-password$/, () => msg("Password changed")],
  ["GET", /^\/health$/, () => ({ APP_ENV: "mock", app: "gps-gateway-api", go_version: "go1.23", status: "ok" })],
  ["GET", /^\/menus$/, () => ok(menus)],

  ["GET", /^\/users$/, ({ query }) => {
    const s = query.get("status") ?? "ACTIVE";
    return ok({
      items: s === "ALL" ? users : users.filter((u) => u.status === s),
      summary: { ACTIVE: users.filter((u) => u.status === "ACTIVE").length, INACTIVE: users.filter((u) => u.status !== "ACTIVE").length, ALL: users.length },
    });
  }],
  ["PUT", /^\/users\/(\d+)\/roles$/, ({ body }, [id]) => {
    const u = users.find((x) => x.user_id === Number(id));
    if (u) u.roles = body.roles;
    return msg("Roles updated");
  }],
  ["PATCH", /^\/users\/(\d+)\/status$/, ({ body }, [id]) => {
    const u = users.find((x) => x.user_id === Number(id));
    if (u) u.status = body.status;
    return msg("Status updated");
  }],
  ["POST", /^\/users\/change-password$/, () => msg("Password changed")],
  ["POST", /^\/users\/register$/, ({ body }) => {
    if (users.some((u) => u.username === body.username)) return fail(409, "Username already exists", "DUPLICATE");
    const role = body.roles?.[0] ?? "VIEWER";
    const u = {
      user_id: nextUserId++,
      username: body.username,
      full_name: body.fullName,
      email: body.email ?? null,
      status: "ACTIVE",
      roles: [role],
      role_level: ROLE_LIST.find((r) => r.code === role)?.role_level ?? 4,
      must_change_password: true,
      last_login_at: null,
    };
    users.push(u);
    return ok(u);
  }],
  ["GET", /^\/roles$/, () => ok(ROLE_LIST.slice(1))],
  ["GET", /^\/roles\/(\w+)\/permissions$/, (_, [id]) => {
    const data = rolePermissions(id);
    return data ? ok(data) : fail(404, "role not found", "ROLE_NOT_FOUND");
  }],
  ["PUT", /^\/roles\/(\w+)\/permissions$/, ({ body }, [id]) => {
    const data = rolePermissions(id);
    if (!data) return fail(404, "role not found", "ROLE_NOT_FOUND");
    const byId = new Map(data.menus.map((m) => [m.menu_id, m]));
    const grants: Record<string, number[]> = {};
    for (const { menuId, permissionId } of body.permissions ?? []) {
      const m = byId.get(menuId);
      if (!m) return fail(400, `invalid role permission input: menuId ${menuId} not found or inactive`, "ROLE_PERMISSION_INVALID");
      if (!m.available.includes(permissionId)) {
        const code = PERMS.find((x) => x.permission_id === permissionId)?.permission_code ?? permissionId;
        return fail(400, `invalid role permission input: permission ${code} is not available for menu ${m.menu_code}`, "ROLE_PERMISSION_INVALID");
      }
      (grants[m.menu_code] ??= []).push(permissionId);
    }
    rolePerms[id] = grants;
    return msg("role permissions updated");
  }],
  ["GET", /^\/dashboard$/, () => dashboard()],
  ["GET", /^\/dashboard\/proxy-models$/, ({ query }) => {
    const code = query.get("proxyCode") ?? "";
    const ids = new Set(sends.filter((s) => s.l.proxyCode === code).map((s) => s.d.mId));
    const models = MODELS.map((m) => {
      const total = live().filter((d) => ids.has(d.mId) && d.GPSModelCode === m.gpsModelCode).length;
      const online = Math.round(total * 0.7);
      return { categoryId: m.categoryId, model: m.gpsModelName, total, online, offline: total - online };
    }).filter((m) => m.total);
    const total = models.reduce((a, m) => a + m.total, 0);
    const online = models.reduce((a, m) => a + m.online, 0);
    return ok({ proxyCode: code, lines: LINES.filter((l) => l.proxyCode === code).map((l) => l.tmType), total, online, offline: total - online, models });
  }],

  ["GET", /^\/category$/, () => ok(CATEGORIES)],
  ["GET", /^\/destination\/selected$/, () => ok(destinations)],
  ["GET", /^\/destination\/info$/, () =>
    ok(PROXIES.map((p) => ({
      proxyCode: p,
      registerType: REGISTER_PROXIES.has(p) ? "API" : "NONE",
      canRemove: proxyDef(p)?.kind === "api",
      sendLines: LINES.filter((l) => l.proxyCode === p).length,
      modelCount: proxyModels(p).length,
      models: proxyModels(p).map((m) => ({ gpsModelCode: m.gpsModelCode, name: m.gpsModelName, categoryId: m.categoryId })),
    })))],

  ["POST", /^\/device\/laststatus$/, () => deviceLastStatus()],
  ["GET", /^\/device\/master$/, () =>
    ok({ categories: CATEGORIES, categoriesError: "", devices, devicesError: "", gpsModels: MODELS, gpsModelsError: "", provinces: PROVINCES, provincesError: "" })],
  ["POST", /^\/device\/master\/upsert$/, ({ body }) => {
    const model = MODELS.find((m) => m.gpsModelCode === body.GPSModelCode) ?? MODELS[0];
    const prov = PROVINCES.find((p) => p.provinceId === body.provinceCode) ?? PROVINCES[0];
    const fields = {
      ...body,
      GPSModelName: model.gpsModelName,
      gpsDltModelId: model.gpsDltModelId,
      provinceName: prov.provinceName,
      provinceShortName: prov.provinceShortName,
      updatedAt: fmt(now()),
    };
    const d = body.mId && devices.find((x) => x.mId === body.mId);
    if (d) Object.assign(d, fields, { deleted: body.deleted === 1 ? true : body.deleted === 0 ? false : d.deleted });
    else devices.push({ ...fields, mId: Math.max(...devices.map((x) => x.mId)) + 1, createdAt: fmt(now()), deleted: false });
    return msg("Saved");
  }],
  // Proposed endpoint (not in the backend yet): destinations each device sends to, keyed by mId
  ["GET", /^\/device\/master\/destination-counts$/, () => ok(destinationCounts())],
  ["DELETE", /^\/device\/master\/(\d+)$/, (_, [id]) => {
    if (destinationCounts()[Number(id)]) return fail(409, "Device is still sending to destinations", "DEVICE_HAS_DESTINATIONS");
    const d = devices.find((x) => x.mId === Number(id));
    if (d) d.deleted = true;
    return msg("Closed");
  }],
  ["GET", /^\/device\/destination\/info\/(\d+)$/, (_, [id]) => destinationInfo(Number(id))],
  ["POST", /^\/device\/destination\/assign$/, ({ body }) => {
    setSending(body.mId, body.proxyCode, body.action === "OPEN");
    return ok({ action: body.action, lines: LINES.filter((l) => l.proxyCode === body.proxyCode).length, mId: body.mId, proxyCode: body.proxyCode });
  }],
  ["GET", /^\/device\/destination\/register\/info$/, ({ query }) => {
    const mId = Number(query.get("mId"));
    const proxyCode = query.get("proxyCode") ?? "";
    const r = registrations.find((x) => x.mId === mId && x.proxyCode === proxyCode);
    // No defaults = no fields: the system builds all the data, so no payload is shown either
    const defaults = proxyCode in REGISTER_DEFAULTS ? REGISTER_DEFAULTS[proxyCode] : { vehicleType: "รถบรรทุก" };
    return ok({
      mId,
      proxyCode,
      registered: !!r,
      nextAction: r ? "UPDATE" : "ADD",
      lastAction: r?.lastAction ?? null,
      regRef: r?.regRef ?? null,
      payload: defaults ? (r?.payload ?? null) : null,
      defaults,
      system: (() => {
        const d = devices.find((x) => x.mId === mId);
        return d ? registerSystem(proxyCode, d) : null;
      })(),
      required: REGISTER_REQUIRED[proxyCode] ?? [],
      registeredAt: r?.registeredAt ?? null,
      registeredBy: r?.registeredBy ?? null,
      updatedAt: r?.updatedAt ?? null,
      updatedBy: r?.updatedBy ?? null,
    });
  }],
  ["POST", /^\/device\/destination\/register$/, ({ body }) => {
    const { mId, proxyCode, action } = body;
    const form: Record<string, unknown> = body.form ?? {};
    // To see a destination refusing: type FAIL in any field
    if (Object.values(form).includes("FAIL")) {
      return fail(502, `${proxyCode} rejected the data`, `REGISTER_${proxyCode}_API_FAILED`);
    }
    const i = registrations.findIndex((r) => r.mId === mId && r.proxyCode === proxyCode);
    if (action === "REMOVE") {
      setSending(mId, proxyCode, false);
      // Without a remove API the registration stays, and opening again is an UPDATE
      if (proxyDef(proxyCode)?.kind === "api" && i >= 0) registrations.splice(i, 1);
    } else {
      setSending(mId, proxyCode, true);
      const d = devices.find((x) => x.mId === mId);
      if (i >= 0) Object.assign(registrations[i], { payload: form, lastAction: action, updatedAt: fmt(now()), updatedBy: "mock" });
      else if (d) registrations.push(registration(d, proxyCode, form, action, now()));
    }
    return ok({ action, httpStatus: 200, logId: 9999, mId, proxyCode, payload: form, response: '{"status":"ok"}' });
  }],
  ["GET", /^\/device\/destination\/registrations$/, ({ query }) => {
    const p = query.get("proxyCode");
    const s = (query.get("search") ?? "").toLowerCase();
    const rows = registrations.filter(
      (r) => (!p || r.proxyCode === p) && (!s || [r.serialNo, r.plateNo, r.deviceId].some((v) => v?.toLowerCase().includes(s))),
    );
    const page = Number(query.get("page") ?? 1);
    return ok({
      ...paged(rows, page, Number(query.get("pageSize") ?? 50)),
      ...(page === 1
        ? { byProxy: [...REGISTER_PROXIES].map((proxyCode) => ({ proxyCode, count: registrations.filter((r) => r.proxyCode === proxyCode).length })) }
        : {}),
    });
  }],
  ["GET", /^\/device\/destination\/registrations\/log$/, () =>
    ok({
      proxies: [...REGISTER_PROXIES],
      devices: live().map((d) => ({ mId: d.mId, serialNo: d.serialNo, plateNo: d.plateNo || null, proxyCodes: [...REGISTER_PROXIES] })),
      actions: ["ADD", "UPDATE", "REMOVE"],
      results: ["SUCCESS", "FAILED"],
    })],
  ["POST", /^\/device\/destination\/registrations\/log$/, ({ body }) => {
    const from = dayjs(body.from);
    const to = dayjs(body.to);
    const s = (body.search ?? "").toLowerCase();
    const rows = regLogs.filter(
      (r) =>
        !dayjs(r.createdAt).isBefore(from) &&
        !dayjs(r.createdAt).isAfter(to) &&
        (!body.mId || r.mId === body.mId) &&
        (!body.proxyCode || r.proxyCode === body.proxyCode) &&
        (!body.action || r.action === body.action) &&
        (!body.result || r.result === body.result) &&
        (!s || [r.serialNo, r.plateNo, r.deviceId].some((v) => v?.toLowerCase().includes(s))),
    );
    return ok(paged(rows, body.page, body.pageSize));
  }],

  ["POST", /^\/device\/proxy\/laststatus$/, ({ body }) => proxyLastStatus(body)],
  ["GET", /^\/device\/proxy\/history$/, () =>
    ok({ destination: destinations, destinationCount: destinations.length, device: proxyList(), deviceCount: live().length })],
  ["POST", /^\/device\/proxy\/history$/, ({ body }) => ok(proxyHistory(body))],
  ["GET", /^\/device\/dlt\/history$/, () => ok({ device: proxyList(), deviceCount: live().length })],
  ["POST", /^\/device\/dlt\/history$/, ({ body }) => dltHistory(body)],
  ["GET", /^\/device\/transmission\/monitoring$/, () => ok({ devices: live() })],
  ["POST", /^\/device\/transmission\/monitoring$/, ({ body }) => transmission(body?.serialno)],

  ["GET", /^\/provider$/, () => ok(CATEGORIES)],
  ["POST", /^\/provider\/device$/, ({ body }) => {
    const fel = body?.categoryId === "FEL";
    const rows: object[] = live()
      .filter((d) => d.categoryId === body?.categoryId)
      .map((d, i) =>
        fel
          ? { accountID: d.accountId, chassisNo: d.chassis, deviceID: d.deviceId, diwSendData: i % 3 === 0, dltPlateNo: d.plateNo, dltSendData: i % 4 !== 0, equipmentType: "TRACKER", serialNumber: d.serialNo }
          : { serialNumber: d.serialNo },
      );
    // The provider also has boxes master closed or never had (Master › Add tags them ถูกลบใน master / ใหม่)
    const inMaster = new Set(devices.map((d) => d.serialNo));
    const closed = devices
      .filter((d) => d.deleted && d.categoryId === body?.categoryId)
      .map((d) =>
        fel
          ? { accountID: d.accountId, chassisNo: d.chassis, deviceID: d.deviceId, diwSendData: false, dltPlateNo: d.plateNo, dltSendData: false, equipmentType: "TRACKER", serialNumber: d.serialNo }
          : { serialNumber: d.serialNo },
      );
    const extra = (PROVIDER_ONLY[body?.categoryId] ?? [])
      .filter((p) => !inMaster.has(p.serialNumber))
      .map((p) => (fel ? { diwSendData: false, dltSendData: false, equipmentType: "TRACKER", ...p } : p));
    rows.unshift(...extra, ...closed);
    return ok(rows, {
      summary: fel
        ? { total: rows.length, dltSend: rows.filter((r: any) => r.dltSendData).length, diwSend: rows.filter((r: any) => r.diwSendData).length }
        : { total: rows.length },
    });
  }],
  ["GET", /^\/provider\/device\/history$/, () =>
    ok(CATEGORIES.map((c) => {
      const ds = live().filter((d) => d.categoryId === c.categoryId);
      return {
        categoryId: c.categoryId,
        categoryName: c.categoryName,
        deleted: false,
        deviceCount: ds.length,
        updatedAt: c.updatedAt,
        FEL: c.categoryId === "FEL"
          ? ds.map((d) => ({ accountID: d.accountId, chassisNo: d.chassis, deviceID: d.deviceId, diwSendData: true, dltPlateNo: d.plateNo, dltSendData: true, equipmentType: "TRACKER", serialNumber: d.serialNo }))
          : [],
        FEP: c.categoryId === "FEP" ? ds.map((d) => ({ serialNumber: d.serialNo })) : [],
      };
    }))],
  ["POST", /^\/provider\/device\/history$/, ({ body }) => gpsHistory(body)],
  ...sysmonRoutes,
  ...configRoutes,
];

/** Stand-in for `fetch(BASE_URL + path, init)` */
export async function mockFetch(path: string, init: RequestInit): Promise<Response> {
  const url = new URL(path, "http://mock");
  const method = (init.method ?? "GET").toUpperCase();
  const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  await new Promise((r) => setTimeout(r, 150 + Math.random() * 350));

  let reply: Json | MockReply = fail(404, `Mock: no handler for ${method} ${url.pathname}`, "NOT_FOUND");
  for (const [m, re, handler] of routes) {
    const match = m === method && re.exec(url.pathname);
    if (match) {
      reply = handler({ method, path: url.pathname, query: url.searchParams, body }, match.slice(1));
      break;
    }
  }
  const { status, body: out } = reply instanceof MockReply ? reply : { status: 200, body: reply };
  console.debug("[mock]", method, url.pathname, status, out);
  return new Response(JSON.stringify(out), { status, headers: { "Content-Type": "application/json" } });
}
