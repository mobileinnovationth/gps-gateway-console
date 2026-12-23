import { ok, type Route } from "../kit";
import type { SysProxyAlertStatus, SysProxyDestination, SysProxyGenerator } from "@/api/sysmon/proxySystem";

/** Mock routes of System Monitor / Proxy System (rows of the design SysProxy.dc.html) */

// [mId, tmId, tmType, proxy, cat, vehicles, generate, record, success, sent, sentStatus, reply, recordDiffM, successDiffM, status]
type Raw = [number, number, string, string, string, number, string, string, string, string, number, string, number, number, SysProxyAlertStatus];
const D = "2026-11-05 ";
const RAW: Raw[] = [
  [207, 6, "location", "DTC", "FEL", 111, "16:36:14.531", "16:35:33.532", "13:08:23.470", "16:36:37.634", 2, "", 3, 210, "ALERT"],
  [326, 11, "send_card", "TDG", "FEL", 90, "16:36:12.489", "16:13:32.441", "16:15:08.543", "16:15:08.543", 1, "TDG SendLocation success status=200 bodySize=76", 25, 23, "ALERT"],
  [148, 7, "event", "DTC", "FEL", 111, "16:35:30.469", "16:33:39.622", "16:20:43.445", "16:35:46.615", 2, 'DTC SendEvent success status=202 bodySize=271 body={"success":true,"message":"Queued for processing","queued_count":1,"failed_count":0}', 5, 18, "ALERT"],
  [11, 1, "location", "IEAT", "FEL", 6, "16:12:48.569", "16:12:48.569", "16:14:27.544", "16:14:27.544", 1, 'IEAT SendLocation success status=200 bodySize=48 body={"code":"1","message":"ok","received_records":3}', 26, 24, "WAIT"],
  [24, 2, "location", "DIW", "FEP", 3, "16:33:42.495", "16:33:42.495", "16:35:36.595", "16:35:36.595", 1, "DIW SendLocation success status=200 bodySize=929", 5, 3, "OK"],
  [1726, 9, "location", "CP", "FEL", 3, "16:36:07.574", "16:35:43.552", "16:36:50.527", "16:36:50.527", 1, "CP SendLocation success status=200 bodySize=21", 3, 2, "OK"],
  [2025, 9, "location", "CP", "FEP", 33, "16:35:47.636", "16:35:47.636", "16:36:50.527", "16:36:50.527", 1, "CP SendLocation success status=200 bodySize=21", 3, 2, "OK"],
  [17, 2, "location", "DIW", "FEL", 8, "16:36:05.532", "16:35:05.514", "16:36:36.613", "16:36:36.613", 1, "DIW SendLocation success status=200 bodySize=497", 3, 2, "OK"],
  [44, 3, "location", "ILMS", "FEL", 101, "16:36:06.553", "16:35:46.615", "16:36:53.590", "16:36:53.590", 1, "ILMS SendLocation success status=200 bodySize=46", 3, 2, "OK"],
  [1189, 13, "location", "NYT", "FEL", 77, "16:35:31.490", "16:35:18.597", "16:36:22.509", "16:36:22.509", 1, "", 3, 2, "OK"],
  [1720, 14, "location", "SCCC", "FEL", 130, "16:35:47.636", "16:35:47.636", "16:36:50.527", "16:36:50.527", 1, "SCCC SendLocation success status=200 bodySize=11644", 3, 2, "OK"],
  [2025, 14, "location", "SCCC", "FEP", 83, "16:35:47.636", "16:35:47.636", "16:36:50.527", "16:36:50.527", 1, "SCCC SendLocation success status=200 bodySize=11644", 3, 2, "OK"],
  [2312, 8, "location", "DLT", "FEL", 1603, "16:36:14.531", "16:35:48.657", "16:37:02.487", "16:37:02.487", 1, "DLT SendLocation success status=200 bodySize=48", 3, 1, "OK"],
  [2025, 8, "location", "DLT", "FEP", 236, "16:35:47.636", "16:35:47.636", "16:37:02.487", "16:37:02.487", 1, "DLT SendLocation success status=200 bodySize=48", 3, 1, "OK"],
  [1219, 15, "location", "TDEM", "FEL", 25, "16:35:46.615", "16:35:46.615", "16:37:06.571", "16:37:06.571", 1, "TDEM SendLocation success status=200 bodySize=15", 3, 1, "OK"],
  [217, 12, "location", "ACC", "FEL", 111, "16:36:10.447", "16:36:03.490", "16:37:11.486", "16:37:11.486", 1, "ACC SendLocation success status=200 bodySize=78", 2, 1, "OK"],
  [502, 4, "location", "LCC", "FEL", 447, "16:36:03.490", "16:36:03.490", "16:37:16.591", "16:37:16.591", 1, "LCC SendLocation success status=200 bodySize=78", 2, 1, "OK"],
  [1148, 10, "location", "TDG", "FEL", 90, "16:36:02.469", "16:36:02.469", "16:37:06.571", "16:37:06.571", 1, "TDG SendLocation success status=200 bodySize=77", 2, 1, "OK"],
  [2088, 16, "location", "TTT", "FEP", 257, "16:36:02.469", "16:36:02.469", "16:37:09.634", "16:37:09.634", 1, "TTT SendLocation success status=200 bodySize=15", 2, 1, "OK"],
];

const serialOf = (mId: number) => "86450703" + String(1000000 + mId * 37).slice(-7);

const destinations: SysProxyDestination[] = RAW.map(
  ([mId, tmId, tmType, proxyCode, categoryId, vehicleCount, gen, rec, success, sent, sentStatus, reply, recordDiffM, successDiffM, alertStatus]) => ({
    alertStatus,
    proxyCode,
    tmId,
    tmType,
    categoryId,
    mId,
    serialNo: serialOf(mId),
    vehicleCount,
    recordTime: D + rec,
    recordDiffM,
    lastSuccessTime: D + success,
    successDiffM,
    generateTime: D + gen,
    sentTime: D + sent,
    sentStatus,
    sentMsgReply: reply,
  }),
);

// Gen FEL running, Gen FEP with no new data (the design's genAlert state), so both card states show
const generators: SysProxyGenerator[] = [
  {
    categoryId: "FEL",
    appName: "master_generatorfel",
    mId: 2312,
    serialNo: "862205050123456",
    maxRecordTime: D + "16:38:48.711",
    processTime: D + "16:39:49.750",
    processMs: 1307,
    agoMinute: 1,
    needAlert: false,
  },
  {
    categoryId: "FEP",
    appName: "master_generatorfep",
    mId: 2025,
    serialNo: "FEP-0098713",
    maxRecordTime: D + "16:21:10.340",
    processTime: D + "16:39:33.604",
    processMs: 137,
    agoMinute: 18,
    needAlert: true,
  },
];

export const routes: Route[] = [
  ["GET", /^\/sysmon\/proxy$/, () => ok({ serverTime: D + "16:39:50.214", generators, destinations })],
];
