import type { Route } from "../kit";
import { routes as appStatus } from "./appStatus";
import { routes as auditLog } from "./auditLog";
import { routes as proxySystem } from "./proxySystem";
import { routes as transactionLog } from "./transactionLog";

/** System Monitor mock routes, one file per page */
export const sysmonRoutes: Route[] = [...proxySystem, ...appStatus, ...transactionLog, ...auditLog];
