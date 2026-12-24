import dayjs from "dayjs";
import type { AppStatusItem, AppStatusSummary } from "@/api";
import { ok, type Route } from "../kit";

/** Mock routes of System Monitor / App Status: the apps of the design (SysAppStatus.dc.html) */

type Seed = Omit<AppStatusItem, "processTime">;

const APPS: Seed[] = [
  {
    appId: "master_gateway", appName: "Master Gateway", group: "service", status: "RUNNING", health: "OK", healthNote: "",
    agoSec: 8, expectedSec: 60, durationSec: 6.4, startTime: "2026-11-03 14:31:57.530", endTime: "2026-11-03 14:32:03.364", version: "2.1.0",
    config: {
      generator: { intervalsec: 15, fel: true, fep: true },
      transmitter: { enabled: true, maxconcurrent: 5, timeoutsec: 120 },
      monitor: { expectedsec: 60 },
    },
  },
  {
    appId: "master_generatorfel", appName: "Gen FEL", group: "service", parentAppId: "master_gateway", status: "RUNNING", health: "OK", healthNote: "",
    agoSec: 9, expectedSec: 60, durationSec: 1.307, startTime: "2026-11-04 16:38:48.699", endTime: "2026-11-04 16:38:49.720", version: "2.1.0",
    config: { note: "job ใน master_gateway (pkg/jobs/genfel) · app_status ใช้หยุดเฉพาะตัวได้", monitor: { expectedsec: 60 } },
    job: { kind: "generator", enabled: true, cycleSec: 15, slow: false, devices: 3912, needAlert: false, diffMinute: 1 },
  },
  {
    appId: "master_generatorfep", appName: "Gen FEP", group: "service", parentAppId: "master_gateway", status: "RUNNING", health: "OK", healthNote: "",
    agoSec: 9, expectedSec: 60, durationSec: 18.6, startTime: "2026-11-04 16:38:15.576", endTime: "2026-11-04 16:38:33.574", version: "2.1.0",
    config: { note: "job ใน master_gateway (pkg/jobs/genfep) · app_status ใช้หยุดเฉพาะตัวได้", monitor: { expectedsec: 60 } },
    job: { kind: "generator", enabled: true, cycleSec: 15, slow: true, devices: 2207, needAlert: false, diffMinute: 1 },
  },
  {
    appId: "master_transmitter", appName: "Transmitter", group: "service", parentAppId: "master_gateway", status: "RUNNING", health: "OK", healthNote: "",
    agoSec: 4, expectedSec: 60, durationSec: 6.2, startTime: "2026-11-04 16:39:40.549", endTime: "2026-11-04 16:39:46.675", version: "2.1.0",
    config: { note: "job ใน master_gateway (pkg/jobs/transmitter) · ส่งตาม DestinationSchedule", monitor: { expectedsec: 60 } },
    job: { kind: "transmitter", enabled: true, cycleSec: 60, slow: false, dests: 21 },
  },
  {
    appId: "gpsgateway_api", appName: "GPS Gateway API", group: "service", status: "RUNNING", health: "OK", healthNote: "",
    agoSec: 2, expectedSec: 120, durationSec: null, startTime: "2026-11-03 08:00:12.322", endTime: null, version: "1.8.3",
    config: { monitor: { expectedsec: 120 } },
  },
  {
    appId: "master_data_worker", appName: "Data Worker", group: "job", status: "RUNNING", health: "OK", healthNote: "",
    agoSec: 240, expectedSec: 600, durationSec: 42.7, startTime: "2026-11-03 14:28:05.497", endTime: "2026-11-03 14:28:48.640", version: "1.2.0",
    config: { monitor: { expectedsec: 600 } },
  },
  {
    appId: "master_db_maintenance_worker", appName: "DB Maintenance", group: "job", status: "RUNNING", health: "OK", healthNote: "",
    agoSec: 52000, expectedSec: 90000, durationSec: 312, startTime: "2026-11-03 00:05:00.230", endTime: "2026-11-03 00:10:12.219", version: "1.0.4",
    config: { monitor: { expectedsec: 90000 } },
  },
  {
    appId: "felite_eventdata_archive", appName: "FE-Lite Event Archive", group: "job", status: "ERROR", health: "ERROR", healthNote: "app_status = ERROR",
    agoSec: 101000, expectedSec: 90000, durationSec: 18.2, startTime: "2026-11-02 02:00:00.158", endTime: "2026-11-02 02:00:18.346", version: "1.0.1",
    config: { monitor: { expectedsec: 90000 } },
  },
  {
    appId: "felite_eventdata_clear", appName: "FE-Lite Event Clear", group: "job", status: "RUNNING", health: "STALE", healthNote: "no process within expectedsec",
    agoSec: 98000, expectedSec: 90000, durationSec: 4.1, startTime: "2026-11-02 03:00:00.173", endTime: "2026-11-02 03:00:04.257", version: "1.0.1",
    config: { monitor: { expectedsec: 90000 } },
  },
  {
    appId: "felite_master", appName: "FE-Lite Master Sync", group: "job", status: "MAINTENANCE", health: "MAINTENANCE", healthNote: "app_status = MAINTENANCE",
    agoSec: 7200, expectedSec: null, durationSec: 9.8, startTime: "2026-11-03 12:30:00.235", endTime: "2026-11-03 12:30:10.255", version: "1.1.0",
    config: {},
  },
];

function list() {
  const apps: AppStatusItem[] = APPS.map((a) => ({
    ...a,
    processTime: a.agoSec == null ? null : dayjs().subtract(a.agoSec, "second").format("YYYY-MM-DD HH:mm:ss.SSS"),
  }));
  const n = (...h: string[]) => apps.filter((a) => h.includes(a.health)).length;
  const summary: AppStatusSummary = {
    total: apps.length,
    ok: n("OK"),
    stale: n("STALE"),
    error: n("ERROR", "STOPPED"),
    off: apps.length - n("OK", "STALE", "ERROR", "STOPPED"),
  };
  return ok({ summary, apps });
}

export const routes: Route[] = [["GET", /^\/sysmon\/apps\/status$/, list]];
