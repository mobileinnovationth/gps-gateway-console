/**
 * API of System Configuration (App / Category / Destination / DestinationSchedule): types + calls.
 * The paths and fields come from the designs (Cfg*.dc.html): view + edit only, rows are added /
 * removed in the DB. Every change is written to the Audit Log under module SYSTEM_CONFIG.
 */
import { getData } from "./http";

/** One key whose current config differs from the default. `added` = not in the default, `secret` = a hidden value that changed. */
export interface ConfigDiff {
  /** Dotted path, e.g. "transmitter.maxconcurrent" */
  key: string;
  default: unknown;
  current: unknown;
  added?: boolean;
  secret?: boolean;
}

/** Rows that carry a JSON config with a read-only default (config_default) to reset to. */
export interface ConfigRow {
  /** Secrets (password / token / authorization) come as "***"; sending "***" back keeps the stored value */
  config: Record<string, unknown> | unknown[] | null;
  /** config_default; changed in SQL only */
  defaultConfig: Record<string, unknown> | null;
  /** The stored JSON can't be parsed */
  configInvalid?: boolean;
  /** Keys that differ from the default; [] = same as default, null = no default / invalid JSON */
  diffs: ConfigDiff[] | null;
}

export interface ConfigList<R, S extends string> {
  items: R[];
  /** Counts for the filter buttons */
  summary?: Partial<Record<S, number>>;
}

/** PATCH result: the fields that really changed (Destination may add "schedule.status") */
export interface ConfigPatchResult {
  fields: string[];
}

// ---- App (dbo.App) ----

export type AppStatusCode = "RUNNING" | "STOPPED" | "MAINTENANCE" | "ERROR" | (string & {});

export interface ConfigAppItem extends ConfigRow {
  appId: string;
  appName: string;
  /** app_version */
  version: string | null;
  /** app_status */
  status: AppStatusCode;
  /** Result of the last run, e.g. SUCCESS / FAILED */
  lastStatus: string | null;
  updatedAt: string | null;
}

export interface ConfigAppList extends ConfigList<ConfigAppItem, "ALL" | "RUNNING" | "STOPPED" | "MAINTENANCE" | "ERROR"> {
  /** Statuses a user may pick (the dropdown uses these, not a fixed list) */
  statusOptions?: string[];
}

export interface ConfigAppPatch {
  version?: string | null;
  status?: string;
  config?: unknown;
}

// ---- Category ----

export interface ConfigCategoryItem extends ConfigRow {
  categoryId: string;
  categoryName: string;
  deleted: boolean;
  updatedAt: string | null;
}

export interface ConfigCategoryPatch {
  deleted?: boolean;
  config?: unknown;
}

// ---- Destination ----

export interface ConfigDestinationItem extends ConfigRow {
  tmId: number;
  proxyCode: string | null;
  tmType: string | null;
  description: string | null;
  /** HTTP / TCP */
  connectionType: string | null;
  /** REST / IP */
  urlType: string | null;
  url: string | null;
  method: string | null;
  /** Devices bound to this line */
  deviceCount: number;
  lastTlId: number | null;
  lastSentAt: string | null;
  deleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ConfigDestinationPatch {
  deleted?: boolean;
  config?: unknown;
}

// ---- DestinationSchedule ----

export interface ConfigScheduleItem {
  tmId: number;
  proxyCode: string | null;
  tmType: string | null;
  description: string | null;
  /** 15 - 300 seconds */
  intervalSec: number;
  status: "ACTIVE" | "INACTIVE" | (string & {});
  /** Thai time from the API (the DB keeps UTC) */
  lastRunAt: string | null;
  nextRunAt: string | null;
  updatedAt: string | null;
  /** The Destination is switched off: the schedule can't be ACTIVE */
  destinationDeleted: boolean;
}

export interface ConfigSchedulePatch {
  intervalSec?: number;
  status?: string;
}

const patch = <B>(url: string, body: B) => getData<ConfigPatchResult>(url, { method: "PATCH", body });
const reset = (url: string) => getData<ConfigPatchResult>(url, { method: "POST" });

export const configApi = {
  apps: {
    list: () => getData<ConfigAppList>("/config/apps"),
    patch: (appId: string, body: ConfigAppPatch) => patch(`/config/apps/${encodeURIComponent(appId)}`, body),
    reset: (appId: string) => reset(`/config/apps/${encodeURIComponent(appId)}/reset`),
  },
  categories: {
    list: () => getData<ConfigList<ConfigCategoryItem, "ALL" | "ACTIVE" | "DELETED">>("/config/categories"),
    patch: (categoryId: string, body: ConfigCategoryPatch) =>
      patch(`/config/categories/${encodeURIComponent(categoryId)}`, body),
    reset: (categoryId: string) => reset(`/config/categories/${encodeURIComponent(categoryId)}/reset`),
  },
  destinations: {
    list: () => getData<ConfigList<ConfigDestinationItem, "ALL" | "ACTIVE" | "DELETED">>("/config/destinations"),
    patch: (tmId: number, body: ConfigDestinationPatch) => patch(`/config/destinations/${tmId}`, body),
    reset: (tmId: number) => reset(`/config/destinations/${tmId}/reset`),
  },
  schedules: {
    list: () => getData<ConfigList<ConfigScheduleItem, "ALL" | "ACTIVE" | "INACTIVE">>("/config/destination-schedules"),
    patch: (tmId: number, body: ConfigSchedulePatch) => patch(`/config/destination-schedules/${tmId}`, body),
  },
};
