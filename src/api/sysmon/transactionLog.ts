/** API of System Monitor / Transaction Log (types + calls) */
import { getData } from "../http";
import type { Paged } from "../types";

/**
 * POST /sysmon/transaction-log body. `from` / `to` are required (range ≤ 1 day, kept 30 days);
 * filters left empty are omitted from the body.
 */
export interface TransactionLogQuery {
  /** `YYYY-MM-DD HH:mm:ss` */
  from: string;
  /** `YYYY-MM-DD HH:mm:ss` */
  to: string;
  /** Part of the destination URL (case-insensitive) */
  destination?: string;
  /** HTTP status the destination answered */
  status?: number;
  page: number;
  pageSize: number;
}

/** One call to a destination API (TransactionLog, tl_*). */
export interface TransactionLogRow {
  /** tl_id */
  id: number;
  /** App that made the call, e.g. master_transmitter */
  appId: string | null;
  type: string | null;
  protocol: string | null;
  destination: string | null;
  port: number | null;
  /** `YYYY-MM-DD HH:mm:ss.SSS` */
  sendTime: string;
  responseTime: string | null;
  /** Seconds from send to response */
  responseSec: number | null;
  /** HTTP status; null = no answer (timeout / could not connect) */
  status: number | null;
  /** tl_msg, ≤ 200 characters */
  message: string | null;
  createdAt: string | null;
}

/** Newest first */
export type TransactionLogPage = Paged<TransactionLogRow>;

export const transactionLogApi = {
  list: (body: TransactionLogQuery) =>
    getData<TransactionLogPage>("/sysmon/transaction-log", {
      method: "POST",
      body,
    }),
};
