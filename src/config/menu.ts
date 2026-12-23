import type { Component } from "vue";

/** Actions a page may expose; which ones the user has comes from GET /menus (`permissions`). */
export type Action =
  | "view"
  | "export"
  | "add"
  | "update"
  | "delete"
  | "duplicate";

/** `permission_code` in GET /menus that grants each action */
export const actionPermission: Record<Action, string> = {
  view: "VIEW",
  export: "EXPORT",
  add: "CREATE",
  duplicate: "CREATE",
  update: "UPDATE",
  delete: "DELETE",
};

/**
 * A page of the console. Which pages are shown, their groups and order come from GET /menus,
 * matched by `code` against the menu's `menu_code`.
 */
export interface MenuItem {
  /** English fallback; the UI shows the i18n text under `menu.<name>` */
  title: string;
  path: string;
  name: string;
  /** `menu_code` of this page in GET /menus, e.g. "DASHBOARD_HOME" */
  code: string;
  icon?: string;
  /** Data retention for history pages, e.g. '7D', '6M'. */
  retention?: string;
  /** The page draws its own heading (PageHeader with actions) instead of the layout's */
  ownHeader?: boolean;
  component: () => Promise<Component>;
}

/** Icons for the API's root menus (keyed by `menu_code`), since GET /menus sends none */
export const groupIcons: Record<string, string> = {
  DASHBOARD: "mdi-view-dashboard",
  MONITORING: "mdi-monitor-eye",
  DEVICE_MANAGEMENT: "mdi-cellphone-link",
  PROXY: "mdi-swap-horizontal",
  USER_MANAGEMENT: "mdi-account-group",
  SYSTEM_MONITOR: "mdi-server",
  SYSTEM_CONFIG: "mdi-cog",
  ACCOUNT: "mdi-account-circle",
};

// Source: GPS_Gateway_Console(Struct).csv - V.1.0.0
export const pages: MenuItem[] = [
  // Dashboard
  {
    title: "Home",
    path: "/dashboard",
    name: "home",
    code: "DASHBOARD_HOME",
    icon: "mdi-home",
    component: () => import("@/views/dashboard/HomeView.vue"),
  },

  // Monitoring
  {
    title: "Device Last Status",
    path: "/monitoring/device-last-status",
    name: "device-last-status",
    code: "MONITORING_DEVICE_LAST_STATUS",
    ownHeader: true,
    component: () => import("@/views/monitoring/DeviceLastStatusView.vue"),
  },
  {
    title: "Proxy Last Status",
    path: "/monitoring/proxy-last-status",
    name: "proxy-last-status",
    code: "MONITORING_PROXY_LAST_STATUS",
    ownHeader: true,
    component: () => import("@/views/monitoring/ProxyLastStatusView.vue"),
  },
  {
    title: "Proxy History (7D)",
    path: "/monitoring/proxy-history",
    name: "proxy-history",
    code: "MONITORING_PROXY_HISTORY",
    ownHeader: true,
    retention: "7D",
    component: () => import("@/views/monitoring/ProxyHistoryView.vue"),
  },
  {
    title: "DLT History (6M)",
    path: "/monitoring/dlt-history",
    name: "dlt-history",
    code: "MONITORING_DLT_HISTORY",
    ownHeader: true,
    retention: "6M",
    component: () => import("@/views/monitoring/DltHistoryView.vue"),
  },
  {
    title: "GPS Data History (6M)",
    path: "/monitoring/gps-data-history",
    name: "gps-data-history",
    code: "MONITORING_GPS_DATA_HISTORY",
    ownHeader: true,
    retention: "6M",
    component: () => import("@/views/monitoring/GpsDataHistoryView.vue"),
  },
  {
    title: "Device Data Transmission",
    path: "/monitoring/device-data-transmission",
    name: "device-data-transmission",
    code: "MONITORING_DEVICE_DATA_TRANSMISSION",
    ownHeader: true,
    component: () => import("@/views/monitoring/DeviceDataTransmissionView.vue"),
  },

  // Device Management
  {
    title: "Master",
    path: "/device/master",
    name: "device-master",
    code: "DEVICE_MASTER",
    ownHeader: true,
    component: () => import("@/views/device/MasterView.vue"),
  },
  {
    title: "Provider",
    path: "/device/provider",
    name: "device-provider",
    code: "DEVICE_PROVIDER",
    component: () => import("@/views/device/ProviderView.vue"),
  },
  {
    title: "Provider (Wialon Lite)",
    path: "/device/provider-wialon-lite",
    name: "device-provider-wialon-lite",
    code: "DEVICE_PROVIDER_WIALON_LITE",
    component: () => import("@/views/device/ProviderWialonLiteView.vue"),
  },

  // Proxy
  {
    title: "Assign Destination",
    path: "/proxy/assign-destination",
    name: "proxy-assign-destination",
    code: "PROXY_ASSIGN_DESTINATION",
    ownHeader: true,
    component: () => import("@/views/proxy/AssignDestinationView.vue"),
  },
  {
    title: "DeviceRegistration",
    path: "/proxy/device-registration",
    name: "proxy-device-registration",
    code: "PROXY_DEVICE_REGISTRATION",
    ownHeader: true,
    component: () => import("@/views/proxy/DeviceRegistrationView.vue"),
  },
  {
    title: "DeviceRegistration Log",
    path: "/proxy/device-registration-log",
    name: "proxy-device-registration-log",
    code: "PROXY_DEVICE_REGISTRATION_LOG",
    ownHeader: true,
    component: () => import("@/views/proxy/DeviceRegistrationLogView.vue"),
  },
  {
    title: "Proxy Support",
    path: "/proxy/support",
    name: "proxy-support",
    code: "PROXY_SUPPORT",
    ownHeader: true,
    component: () => import("@/views/proxy/ProxySupportView.vue"),
  },

  // User Management
  {
    title: "Register",
    path: "/users/register",
    name: "user-register",
    code: "USER_REGISTER",
    ownHeader: true,
    component: () => import("@/views/users/RegisterView.vue"),
  },
  {
    title: "Change User Password",
    path: "/users/change-password",
    name: "user-change-password",
    code: "USER_CHANGE_PASSWORD",
    ownHeader: true,
    component: () => import("@/views/users/ChangeUserPasswordView.vue"),
  },
  {
    title: "Roles & Permissions",
    path: "/users/roles-permissions",
    name: "user-roles-permissions",
    code: "USER_ROLES_PERMISSIONS",
    ownHeader: true,
    component: () => import("@/views/users/RolesPermissionsView.vue"),
  },

  // System Monitor
  {
    title: "Proxy System",
    path: "/system-monitor/proxy-system",
    name: "sm-proxy-system",
    code: "SYSTEM_MONITOR_PROXY_SYSTEM",
    ownHeader: true,
    component: () => import("@/views/system-monitor/ProxySystemView.vue"),
  },
  {
    title: "GPS Gateway System",
    path: "/system-monitor/gps-gateway-system",
    name: "sm-gps-gateway-system",
    code: "SYSTEM_MONITOR_GPS_GATEWAY_SYSTEM",
    component: () => import("@/views/system-monitor/GpsGatewaySystemView.vue"),
  },
  {
    title: "App Status",
    path: "/system-monitor/app-status",
    name: "sm-app-status",
    code: "SYSTEM_MONITOR_APP_STATUS",
    ownHeader: true,
    component: () => import("@/views/system-monitor/AppStatusView.vue"),
  },
  {
    title: "Transaction Log",
    path: "/system-monitor/transaction-log",
    name: "sm-transaction-log",
    code: "SYSTEM_MONITOR_TRANSACTION_LOG",
    ownHeader: true,
    component: () => import("@/views/system-monitor/TransactionLogView.vue"),
  },
  {
    title: "Audit Log",
    path: "/system-monitor/audit-log",
    name: "sm-audit-log",
    code: "SYSTEM_MONITOR_AUDIT_LOG",
    ownHeader: true,
    component: () => import("@/views/system-monitor/AuditLogView.vue"),
  },

  // System Configuration
  {
    title: "App",
    path: "/config/app",
    name: "config-app",
    code: "SYSTEM_CONFIG_APP",
    component: () => import("@/views/config/AppView.vue"),
    ownHeader: true,
  },
  {
    title: "Category",
    path: "/config/category",
    name: "config-category",
    code: "SYSTEM_CONFIG_CATEGORY",
    component: () => import("@/views/config/CategoryView.vue"),
    ownHeader: true,
  },
  {
    title: "Destination",
    path: "/config/destination",
    name: "config-destination",
    code: "SYSTEM_CONFIG_DESTINATION",
    component: () => import("@/views/config/DestinationView.vue"),
    ownHeader: true,
  },
  {
    title: "Destination Schedule",
    path: "/config/destination-schedule",
    name: "config-destination-schedule",
    code: "SYSTEM_CONFIG_DESTINATION_SCHEDULE",
    component: () => import("@/views/config/DestinationScheduleView.vue"),
    ownHeader: true,
  },

  // Account
  {
    title: "Change Password",
    path: "/account/change-password",
    name: "account-change-password",
    code: "ACCOUNT_CHANGE_PASSWORD",
    component: () => import("@/views/account/ChangePasswordView.vue"),
  },
];
