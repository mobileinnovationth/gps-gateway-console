/** API of System Monitor / Audit Log (types + calls) */
import { getData } from "../http";
import type { Paged } from "../types";

/** Module an audit entry belongs to; the backend may add more */
export type AuditModule =
  | "USER_MANAGEMENT"
  | "DEVICE_MASTER"
  | "DESTINATION_ASSIGN"
  | "DESTINATION_REGISTER"
  | (string & {});

/** POST /sysmon/audit-log body: a time range (at most 31 days) + an optional user. */
export interface AuditLogQuery {
  /** `YYYY-MM-DD HH:mm:ss` */
  from: string;
  /** `YYYY-MM-DD HH:mm:ss` */
  to: string;
  /** Part of a username (or full name); left out = every user */
  username?: string;
  page: number;
  pageSize: number;
}

/** One thing a user did (add / edit / delete / open-close sending / manage users). */
export interface AuditLogRow {
  /** audit_id */
  id: number;
  username: string;
  fullName?: string | null;
  module: AuditModule;
  /** e.g. INSERT, UPDATE, DELETE, RESTORE, OPEN, CLOSE, REGISTER, ROLES, STATUS_ACTIVE … */
  action: string;
  /** What changed; free-form per module / action */
  detail: Record<string, unknown> | null;
  ipAddress: string | null;
  /** `YYYY-MM-DD HH:mm:ss.SSS` */
  createdAt: string;
}

export type AuditLogPage = Paged<AuditLogRow>;

export const auditLogApi = {
  /** Audit entries in a time range, newest first. A range over 31 days fails (AUDIT_LOG_DATE_RANGE_TOO_LARGE). */
  search: (body: AuditLogQuery) =>
    getData<AuditLogPage>("/sysmon/audit-log", { method: "POST", body }),
};
