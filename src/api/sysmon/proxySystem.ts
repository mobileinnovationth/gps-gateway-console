/**
 * API of System Monitor / Proxy System (types + calls).
 *
 * The design (SysProxy.dc.html) names no endpoint: the path and the field names are inferred.
 * Fields shared with the dashboard (DashboardGenerator / DashboardDestination) keep its names.
 */
import { getData } from "../http";

/** alertStatus of a destination line, worst first */
export type SysProxyAlertStatus = "ALERT" | "WAIT" | "OK";

/** One generator (Gen FEL / Gen FEP) */
export interface SysProxyGenerator {
  /** FEL | FEP */
  categoryId: string;
  /** App that generates the data, e.g. master_generatorfel */
  appName: string;
  /** Box (mId) of the latest generated data */
  mId: number | null;
  serialNo: string | null;
  /** Latest data of the category, `YYYY-MM-DD HH:mm:ss.SSS` */
  maxRecordTime: string | null;
  /** Start of the latest generator round, `YYYY-MM-DD HH:mm:ss.SSS` */
  processTime: string | null;
  /** How long the latest round took, ms */
  processMs: number | null;
  /** Minutes from maxRecordTime to now (DB time) */
  agoMinute: number | null;
  /** No new data: shown as ALERT */
  needAlert: boolean;
}

/** One line = destination (tmId) × Gen (FEL / FEP) */
export interface SysProxyDestination {
  alertStatus: SysProxyAlertStatus;
  proxyCode: string;
  tmId: number;
  tmType: string;
  categoryId: string;
  /** Box (mId) sent last in this line */
  mId: number | null;
  serialNo: string | null;
  vehicleCount: number;
  /** Record time of the latest data sent */
  recordTime: string | null;
  /** Minutes since recordTime */
  recordDiffM: number | null;
  lastSuccessTime: string | null;
  /** Minutes since the last successful send */
  successDiffM: number | null;
  generateTime?: string | null;
  sentTime?: string | null;
  sentStatus?: number | null;
  /** Latest reply of the destination ("" = none) */
  sentMsgReply: string | null;
}

/** GET /sysmon/proxy (inferred) */
export interface SysProxyResponse {
  /** DB time of the answer, `YYYY-MM-DD HH:mm:ss.SSS` (optional: the page falls back to the browser time) */
  serverTime?: string;
  generators: SysProxyGenerator[];
  destinations: SysProxyDestination[];
}

export const sysProxyApi = {
  get: () => getData<SysProxyResponse>("/sysmon/proxy"),
};
