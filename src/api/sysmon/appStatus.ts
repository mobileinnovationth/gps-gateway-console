/**
 * API of System Monitor / App Status (types + calls).
 *
 * The design (SysAppStatus.dc.html) only says that health / healthNote / summary / job.slow
 * come from the API (services/sysmon_app.go appHealth). The path and the field names below
 * are inferred from the design's mock data; check them against the backend.
 */
import { getData } from "../http";

/** Health worked out by the API. Anything else (e.g. a legacy app) counts as "off". */
export type AppHealth = "OK" | "STALE" | "ERROR" | "STOPPED" | "MAINTENANCE";

/** Section of the page: services that run all the time, or jobs that run on a schedule */
export type AppGroup = "service" | "job";

/** A job that runs inside another app (e.g. Gen FEL / Gen FEP / Transmitter in master_gateway) */
export interface AppJob {
  kind: "generator" | "transmitter";
  /** Turned on in the gateway's config */
  enabled: boolean;
  /** Seconds between two runs */
  cycleSec: number;
  /** The last run took longer than one cycle (from the API) */
  slow: boolean;
  /** No new data for over 10 minutes (from the API) */
  needAlert?: boolean;
  /** generator: devices in the category */
  devices?: number;
  /** generator: minutes since the latest data */
  diffMinute?: number | null;
  /** transmitter: destinations */
  dests?: number;
}

/** One row of dbo.app */
export interface AppStatusItem {
  appId: string;
  appName: string;
  group: AppGroup;
  /** appId of the app this job runs in */
  parentAppId?: string | null;
  /** app_status, e.g. RUNNING / ERROR / MAINTENANCE */
  status: string;
  health: AppHealth | string;
  /** Why health is not OK, e.g. "app_status = ERROR" */
  healthNote: string;
  /** Last time the app did any work */
  processTime: string | null;
  /** Seconds since processTime, when the API answered */
  agoSec: number | null;
  /** app_config.monitor.expectedsec; null = not set */
  expectedSec: number | null;
  /** Seconds the last run took; null while still running / unknown */
  durationSec: number | null;
  startTime: string | null;
  endTime: string | null;
  version: string;
  /** app_config as stored */
  config: Record<string, unknown> | null;
  job?: AppJob | null;
}

/** Counts by health (from the API) */
export interface AppStatusSummary {
  total: number;
  ok: number;
  stale: number;
  /** ERROR / STOPPED */
  error: number;
  /** MAINTENANCE / legacy apps */
  off: number;
}

/** GET /sysmon/apps/status */
export interface AppStatusResponse {
  summary?: AppStatusSummary;
  apps: AppStatusItem[];
}

export const appStatusApi = {
  list: () => getData<AppStatusResponse>("/sysmon/apps/status"),
};
