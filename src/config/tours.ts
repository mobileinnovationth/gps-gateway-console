/**
 * Guided tour of each page, by route name (config/menu.ts): step key -> CSS selector inside the page.
 * Texts: i18n `tour.pages.<route name>.<key>`, else the shared `tour.common.<key>`.
 * Every page starts with its heading and `tour.pages.<route name>.about`.
 *
 * A step whose element is not on the page is skipped (no rows yet, no permission, nothing picked),
 * so after renaming a class used here, check that the step still shows.
 */
export type PageTour = Record<string, string>;

const REFRESH = ".gw-auto-refresh";
const EXPORT = "[data-tour=export]";
/** Button at the end of the first row */
const ROW_BUTTON = "tbody td:last-child .v-btn";

const config: PageTour = { cfgTools: ".cfg-tools", cfgDiff: ".cfg-diff", cfgEdit: ROW_BUTTON };

export const pageTours: Record<string, PageTour> = {
  home: {
    problems: ".problem-banner",
    stats: ".stats",
    generators: ".gens > :first-child",
    byDest: ".proxy-select",
    issues: ".scroll-target > :first-child",
    apps: ".apps > :first-child",
  },

  // Monitoring
  "device-last-status": { stats: ".stats", filters: ".filters", refresh: REFRESH, export: EXPORT, view: ROW_BUTTON },
  "proxy-last-status": {
    destination: ".dest-row",
    stats: ".stats",
    filters: ".toolbar",
    refresh: REFRESH,
    export: EXPORT,
    view: ROW_BUTTON,
  },
  "proxy-history": {
    device: ".search__row:nth-child(1)",
    range: ".search__row:nth-child(2)",
    stats: ".stats",
    export: EXPORT,
    view: ROW_BUTTON,
  },
  "dlt-history": {
    device: ".search-row:nth-child(1)",
    range: ".search-row--end",
    result: ".result-head",
    export: EXPORT,
    view: ROW_BUTTON,
  },
  "gps-data-history": {
    device: ".search__row:nth-child(1)",
    range: ".search__row--dates",
    type: ".type-filter",
    export: EXPORT,
    view: ROW_BUTTON,
  },
  "device-data-transmission": { input: ".tx-search", check: ".tx-actions", result: ".tx-result", refresh: REFRESH },

  // Device Management
  "device-master": {
    filters: ".master__toolbar",
    destinations: ".dest-link",
    actions: ".row-actions",
    add: "[data-tour=add]",
    export: EXPORT,
  },
  "device-provider": {
    tabs: "[role=tablist]",
    cards: ".cards",
    filters: ".filter-q",
    export: EXPORT,
    table: ".rows thead",
  },
  "device-provider-wialon-lite": {},

  // Proxy
  "proxy-assign-destination": {
    search: ".search-row",
    vehicle: ".vehicle-grid",
    legend: ".legend",
    toggle: ".dest-row",
    duplicate: ".card__head .v-btn",
  },
  "proxy-device-registration": { stats: ".stats", filters: ".filters", export: EXPORT, view: ROW_BUTTON },
  "proxy-device-registration-log": { range: ".dates", filters: ".filters", export: EXPORT, view: ROW_BUTTON },
  "proxy-support": {
    stats: ".ps-stats",
    view: ".ps-toolbar__filters",
    search: ".ps-search",
    card: ".ps-cards > :first-child, .ps-matrix-wrap thead",
  },

  // User Management
  "user-register": {
    account: "[aria-labelledby=reg-account]",
    password: "[aria-labelledby=reg-password]",
    role: "[aria-labelledby=reg-role]",
    submit: ".actions",
  },
  "user-change-password": { filters: ".toolbar", actions: ".row-actions" },
  "user-roles-permissions": { roles: ".role-tabs", permissions: ".grid thead", row: ".grid__row-btn" },

  // System Monitor
  "sm-proxy-system": {
    generators: ".gens > :first-child",
    filter: ".block__head .gw-segmented",
    table: "thead",
    refresh: REFRESH,
  },
  "sm-gps-gateway-system": {},
  "sm-app-status": { stats: ".stats", filters: ".toolbar", refresh: REFRESH, view: ROW_BUTTON },
  "sm-transaction-log": {
    range: ".search__row:nth-child(1)",
    filters: ".search__row:nth-child(2)",
    export: EXPORT,
    view: ROW_BUTTON,
  },
  "sm-audit-log": {
    range: ".filter-card .row:nth-child(1)",
    user: ".filter-card .row--end",
    filters: ".web-filters",
    view: ROW_BUTTON,
  },

  // System Configuration
  "config-app": config,
  "config-category": config,
  "config-destination": config,
  "config-destination-schedule": config,

  // Account
  "account-change-password": { form: "form", rules: ".rules" },
};
