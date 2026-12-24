/** Guided tour texts. Steps and what they point at: composables/useTour.ts (layout), config/tours.ts (pages) */
export default {
  start: "How to use",
  thisPage: "Tour of this page",
  layout: "Tour of the menu and top bar",
  next: "Next",
  prev: "Back",
  done: "Done",
  steps: {
    menu: {
      title: "Menu",
      text: "Every page your role can open. While the menu is minimized, hover over an icon to see its pages.",
    },
    expand: {
      title: "Expand / minimize the menu",
      text: "Switch between icons only and full menu names. Your choice is remembered in this browser.",
    },
    tabs: {
      title: "Open pages",
      text: "Each page you open stays here as a tab. Right-click a tab to reload it or close the others.",
    },
    language: { title: "Language", text: "Switch between Thai and English." },
    theme: { title: "Light / dark theme", text: "Pick the one that is easier on your eyes." },
    account: { title: "Your account", text: "Change your password or log out here." },
    help: {
      title: "How to use each page",
      text: "Every page has its own tour. Press this button on any page to open it, or to see this one again.",
    },
  },
  common: {
    refresh: {
      title: "Refresh",
      text: "The page reloads by itself at the interval you choose. Press Refresh to load the latest data now.",
    },
    export: { title: "Export to Excel", text: "Download the results as an Excel file. Available once there are results." },
    view: { title: "Details", text: "Open the full details of this row." },
    cfgTools: { title: "Filter and search", text: "Show only some of the items, or type to find one." },
    cfgDiff: {
      title: "Compared with the default",
      text: "How many config values differ from the default. A red label means the stored config is not valid JSON.",
    },
    cfgEdit: {
      title: "Edit",
      text: "Open the item to change it, or just to read it if you have no Update permission. Every change is written to the Audit Log.",
    },
  },
  pages: {
    home: {
      about: { text: "Shows whether data is reaching its destinations right now, problems first." },
      problems: { title: "Problems now", text: "Appears only when something needs attention. The link jumps to the list below." },
      stats: {
        title: "Overview",
        text: "ALERT = a destination that is far behind or never received data. WAIT = new data is waiting for the next round.",
      },
      generators: { title: "Incoming data", text: "How fresh the data from FEL / FEP is, and how many devices are online." },
      byDest: { title: "Devices by destination", text: "Pick a destination to see its devices by GPS model." },
      issues: { title: "Destinations with problems", text: "Status of every destination. The link on the right opens Proxy System for details." },
      apps: { title: "Apps with problems", text: "Apps that reported an error or have been silent for too long." },
    },
    "device-last-status": {
      about: { text: "The latest status of every device: online or offline, last data time, and whether the gateway keeps up with the provider." },
      stats: { title: "Summary", text: "Click a card to show only the devices with that status." },
      filters: { title: "Filters", text: "Search, or narrow the list by category and GPS model." },
      view: { title: "Device details", text: "Compare times with the provider, see each destination, and open the position on a map." },
    },
    "proxy-last-status": {
      about: { text: "The latest delivery of each device to one destination: what was sent, what failed and what is still waiting." },
      destination: { title: "Pick a destination first", text: "The page is empty until you choose one. Each option is one sending line." },
      stats: { title: "Summary", text: "Click a card to show only the devices with that delivery status." },
      filters: { title: "Filters", text: "Search, or narrow the results by category and GPS model." },
      view: { title: "Delivery details", text: "See the destination's reply and this device's other sending lines." },
    },
    "proxy-history": {
      about: { text: "Every point one device sent to a destination: when, how late, and what the destination replied. Kept for 7 days." },
      device: { title: "Device and destination", text: "Choose which device and which destination to check." },
      range: { title: "Time range", text: "Up to 24 hours per search. Use a quick range or set the times yourself, then press Search." },
      stats: { title: "Summary", text: "After searching, click a card to show only the points with that result." },
    },
    "dlt-history": {
      about: { text: "GPS data sent to the Department of Land Transport for one device. Kept for 6 months." },
      device: { title: "Device and time", text: "Choose the device and a time range of up to 24 hours." },
      range: { title: "Quick range and Search", text: "Pick a ready-made range and how many rows per page, then press Search." },
      result: { title: "Results", text: "The device you searched for and the number of rows found." },
      export: { title: "Export to Excel", text: "Downloads every row in the range, not only the page on screen." },
    },
    "gps-data-history": {
      about: { text: "Raw GPS data from the provider (FE Lite / FE Pro) for one device. Kept for 6 months." },
      device: { title: "Type and device", text: "Choose the category first, then the device." },
      range: { title: "Time range", text: "Up to 24 hours per search. Use a quick range or set the times yourself, then press Search." },
      type: { title: "Data type", text: "After searching, show only one type of data." },
      view: { title: "Raw data", text: "See everything the provider sent for this row." },
    },
    "device-data-transmission": {
      about: { text: "Answers \"where has this vehicle's data been sent?\" by checking every destination of a device at once." },
      input: { title: "Serial numbers", text: "Type or paste up to 10 serial numbers. Duplicates are removed for you." },
      check: { title: "Check", text: "Press to check the latest delivery of these devices." },
      result: { title: "Results", text: "A summary of the check. Each device below lists its destinations and their status." },
    },
    "device-master": {
      about: { text: "Every GPS device in the system. Add, edit or remove devices here." },
      filters: { title: "Search and status", text: "Type to find a device, or show only the ones with a given status." },
      destinations: { title: "Destinations", text: "How many destinations this device sends to. Click to manage them in Assign Destination." },
      actions: { title: "Manage a device", text: "Edit, duplicate or delete. You only see the buttons your role allows; a deleted device can be restored instead." },
      add: { title: "Add a device", text: "Opens a form on the right. Set its destinations afterwards in Assign Destination." },
    },
    "device-provider": {
      about: { text: "Devices in the provider's system. Use it to check that a device exists there and whether DLT / DIW sending is on." },
      tabs: { title: "Provider", text: "Switch between providers." },
      cards: { title: "Summary", text: "Number of devices. For FE Lite, click a card to filter by DLT / DIW sending." },
      filters: { title: "Search", text: "Type to find a device in the list." },
      table: { title: "Device list", text: "What the provider has on record. FE Pro gives the serial number only." },
    },
    "device-provider-wialon-lite": {
      about: { text: "This page is planned for the next phase and has no data yet." },
    },
    "proxy-assign-destination": {
      about: { text: "Choose where each device's data is sent." },
      search: { title: "Pick a device first", text: "Search by serial number. Once the device is shown, open this tour again to see the remaining steps." },
      vehicle: { title: "Vehicle details", text: "Some destinations need the plate, province or chassis number. Save here before registering." },
      legend: { title: "Types of destination", text: "What happens at the destination when you tick or untick it." },
      toggle: { title: "Start / stop sending", text: "Tick to start sending, untick to stop. This takes effect right away; destinations that need registration ask you to confirm first." },
      duplicate: { title: "Move to a new serial", text: "Copies the destinations to another device, e.g. when a box is replaced. Available when the device is sending somewhere." },
    },
    "proxy-device-registration": {
      about: { text: "Devices currently registered at each destination. View only." },
      stats: { title: "By destination", text: "Number of registered devices. Click a card to show only that destination." },
      filters: { title: "Filters", text: "Choose a destination or type a search, then press Search." },
      view: { title: "Registration details", text: "See what was sent and the reply, with links to the log and Assign Destination." },
    },
    "proxy-device-registration-log": {
      about: { text: "Every registration call to a destination, successful or not. View only." },
      range: { title: "Time range", text: "Up to 31 days per search." },
      filters: { title: "Filters", text: "Narrow by device, destination, action or result, then press Search." },
      view: { title: "Call details", text: "See the data sent, the reply and the error message, if any." },
    },
    "proxy-support": {
      about: { text: "Which GPS models each destination accepts. A device with an unsupported model can't be sent or registered there." },
      stats: { title: "Summary", text: "Totals of destinations and GPS models." },
      view: { title: "Views", text: "Switch between a card per destination and a table of all models, or filter by type." },
      search: { title: "Search", text: "Find a destination or a GPS model." },
      card: { title: "Supported models", text: "The models a destination supports and how sending to it is opened or closed." },
    },
    "user-register": {
      about: { text: "Create a new user in 3 steps." },
      account: { title: "1. Account", text: "Username and contact details." },
      password: { title: "2. Temporary password", text: "The rules get ticked as you type. Send it to the user safely; they must change it on first login." },
      role: { title: "3. Role", text: "Decides which menus the user can open." },
      submit: { title: "Create", text: "Check the details, then create the user. Reset clears the form." },
    },
    "user-change-password": {
      about: { text: "Manage users with a role below yours." },
      filters: { title: "Status and search", text: "Switch between user statuses, or type to find a user." },
      actions: { title: "Manage a user", text: "Reset the password, change the role, or enable / disable the user. A password reset logs the user out everywhere." },
    },
    "user-roles-permissions": {
      about: { text: "Set what each role can do on each menu." },
      roles: { title: "Pick a role", text: "SUPER_ADMIN always has every permission, so it is not listed." },
      permissions: { title: "Permissions", text: "Tick a box to grant it. A dash means the menu has no such permission. Ticking anything else also ticks View." },
      row: { title: "Whole row", text: "Tick or clear every permission of this menu. Nothing changes until you press Save in the bar that appears at the bottom." },
    },
    "sm-proxy-system": {
      about: { text: "Is the system generating data and sending it to every destination? View only." },
      generators: { title: "Generator", text: "The latest round of FEL / FEP. A red label means there has been no new data for too long." },
      filter: { title: "Filter by status", text: "Show only the destinations that are ALERT, WAIT or OK." },
      table: { title: "Destinations", text: "Problems come first. Click a reply to read it in full." },
    },
    "sm-gps-gateway-system": {
      about: { text: "This page is not connected to data yet." },
    },
    "sm-app-status": {
      about: { text: "Status of every app and its last run. To change a status, go to System Configuration › App." },
      stats: { title: "Summary", text: "How many apps are running normally and how many have problems." },
      filters: { title: "Filters", text: "Show only one status, or type to find an app." },
      view: { title: "App details", text: "See its last run, version and the jobs inside it." },
    },
    "sm-transaction-log": {
      about: { text: "Every call the system made to a destination. Kept for 30 days." },
      range: { title: "Time range", text: "Up to 1 day per search." },
      filters: { title: "Filters", text: "Type part of the destination URL or an HTTP status such as 500, then press Search." },
      view: { title: "Call details", text: "See the full record of this call." },
    },
    "sm-audit-log": {
      about: { text: "Who did what in the system, and when." },
      range: { title: "Time range", text: "Up to 31 days per search." },
      user: { title: "User", text: "Leave empty for everyone, then press Search." },
      filters: { title: "Filter the results", text: "By module or action. This only applies to the page that is loaded." },
      view: { title: "Details", text: "See exactly what was changed." },
    },
    "config-app": {
      about: { text: "Version, status and config of each app. Changes affect the running service, so check them before saving." },
    },
    "config-category": {
      about: { text: "Device categories (FEL / FEP). You can edit the config and turn a category on or off." },
    },
    "config-destination": {
      about: { text: "Each destination's sending lines. You can edit the config and turn a line on or off." },
    },
    "config-destination-schedule": {
      about: { text: "How often each line sends, and whether it is active. A line whose destination is off can't be active." },
    },
    "account-change-password": {
      about: { text: "Change the password of your own account." },
      form: { title: "Fill in the form", text: "Enter your current password, then the new one twice." },
      rules: { title: "Password rules", text: "Each rule is ticked once your new password meets it." },
    },
  },
};
