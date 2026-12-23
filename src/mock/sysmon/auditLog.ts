import dayjs from "dayjs";
import { fail, ok, type Route } from "../kit";

/** Mock routes of System Monitor / Audit Log */

const MAX_DAYS = 31;

interface Entry {
  id: number;
  username: string;
  fullName: string;
  module: string;
  action: string;
  detail: Record<string, unknown>;
  ipAddress: string;
  createdAt: string;
}

const USERS = [
  { username: "wittayat", fullName: "Wittayat", ip: "10.0.1.25" },
  { username: "mobilea", fullName: "สมศรี แอดมิน", ip: "10.0.1.31" },
  { username: "mobileo", fullName: "อนันต์ โอเปอเรเตอร์", ip: "10.0.1.40" },
];

/** The design's examples: [days ago, time, user index, module, action, detail] */
const DESIGN: [number, string, number, string, string, Record<string, unknown>][] = [
  [0, "16:21:08.476", 0, "USER_MANAGEMENT", "ROLES", { before: ["OPERATOR"], after: ["VIEWER"] }],
  [0, "15:02:44.441", 1, "USER_MANAGEMENT", "STATUS_INACTIVE", { username: "somchai" }],
  [0, "14:48:10.458", 2, "DESTINATION_ASSIGN", "CLOSE", { proxyCode: "DLT", lines: 2 }],
  [0, "14:40:57.541", 2, "DESTINATION_REGISTER", "UPDATE", { proxyCode: "NOSTRA", result: "SAVE_FAILED" }],
  [0, "13:15:02.360", 2, "DEVICE_MASTER", "UPDATE", { serialNo: "860999888777666", plateNo: "70-1234", provinceCode: 20 }],
  [0, "11:30:19.441", 1, "DEVICE_MASTER", "RESTORE", { serialNo: "860123456780001" }],
  [0, "10:58:41.496", 2, "DEVICE_MASTER", "INSERT", { serialNo: "860555444333222", categoryId: "FEL", GPSModelCode: 12 }],
  [0, "10:12:33.342", 0, "USER_MANAGEMENT", "ROLE_PERMISSIONS", { role: "OPERATOR", permissions: 24 }],
  [0, "09:45:00.445", 1, "USER_MANAGEMENT", "REGISTER", { username: "somchai", roles: ["OPERATOR"] }],
  [1, "17:20:11.334", 1, "USER_MANAGEMENT", "STATUS_ACTIVE", { username: "mobilev" }],
  [1, "16:05:39.583", 2, "DEVICE_MASTER", "DELETE", { serialNo: "860123456780001", lastStatusDeleted: 1, proxyStatusDeleted: 0 }],
  [1, "15:44:27.556", 2, "DESTINATION_ASSIGN", "OPEN", { proxyCode: "TTT", lines: 1 }],
];

/** More (older) entries so 7 / 31 days have several pages */
const EXTRA: [string, string, () => Record<string, unknown>][] = [
  ["DEVICE_MASTER", "UPDATE", () => ({ serialNo: serial(), plateNo: `${n(10, 99)}-${n(1000, 9999)}`, provinceCode: n(1, 77) })],
  ["DEVICE_MASTER", "INSERT", () => ({ serialNo: serial(), categoryId: "FEL", GPSModelCode: n(1, 20) })],
  ["DEVICE_MASTER", "DELETE", () => ({ serialNo: serial(), lastStatusDeleted: 1, proxyStatusDeleted: n(0, 1) })],
  ["DESTINATION_ASSIGN", "OPEN", () => ({ proxyCode: proxy(), lines: n(1, 3) })],
  ["DESTINATION_ASSIGN", "CLOSE", () => ({ proxyCode: proxy(), lines: n(1, 3) })],
  ["DESTINATION_REGISTER", "UPDATE", () => ({ proxyCode: proxy(), result: n(0, 4) ? "SUCCESS" : "SAVE_FAILED" })],
  ["USER_MANAGEMENT", "STATUS_ACTIVE", () => ({ username: "mobilev" })],
  ["USER_MANAGEMENT", "ROLES", () => ({ before: ["VIEWER"], after: ["OPERATOR"] })],
];

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const n = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const serial = () => `860${String(n(0, 999999999999)).padStart(12, "0")}`;
const proxy = () => ["DLT", "TTT", "NOSTRA"][n(0, 2)];

const today = dayjs().startOf("day");
const entries: Entry[] = [
  ...DESIGN.map(([ago, time, u, module, action, detail]) => ({ ago, time, u, module, action, detail })),
  ...Array.from({ length: 140 }, () => {
    const [module, action, detail] = EXTRA[n(0, EXTRA.length - 1)];
    const time = `${String(n(8, 18)).padStart(2, "0")}:${String(n(0, 59)).padStart(2, "0")}:${String(n(0, 59)).padStart(2, "0")}.${String(n(0, 999)).padStart(3, "0")}`;
    return { ago: n(2, 45), time, u: n(0, 2), module, action, detail: detail() };
  }),
]
  .map((e) => ({
    username: USERS[e.u].username,
    fullName: USERS[e.u].fullName,
    module: e.module,
    action: e.action,
    detail: e.detail,
    ipAddress: USERS[e.u].ip,
    createdAt: `${today.subtract(e.ago, "day").format("YYYY-MM-DD")} ${e.time}`,
  }))
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  .map((e, i, all) => ({ id: all.length - i, ...e }));

export const routes: Route[] = [
  ["POST", /^\/sysmon\/audit-log$/, ({ body }) => {
    const from = dayjs(body?.from);
    const to = dayjs(body?.to);
    if (!body?.from || !body?.to || !from.isValid() || !to.isValid())
      return fail(400, "from and to are required (YYYY-MM-DD HH:mm:ss)", "INVALID_REQUEST");
    if (to.isBefore(from)) return fail(400, "to must not be before from", "INVALID_DATE_RANGE");
    if (to.diff(from, "hour", true) > MAX_DAYS * 24)
      return fail(400, `date range must not exceed ${MAX_DAYS} days`, "AUDIT_LOG_DATE_RANGE_TOO_LARGE");

    const q = String(body.username ?? "").trim().toLowerCase();
    const rows = entries.filter((e) => {
      const at = dayjs(e.createdAt);
      return (
        !at.isBefore(from) &&
        !at.isAfter(to) &&
        (!q || e.username.toLowerCase().includes(q) || e.fullName.toLowerCase().includes(q))
      );
    });
    const page = Math.max(1, Number(body.page) || 1);
    const pageSize = Math.max(1, Number(body.pageSize) || 50);
    return ok({ items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize });
  }],
];
