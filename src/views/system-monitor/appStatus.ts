import type { AppJob, AppStatusItem } from "@/api";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";
import { i18n } from "@/i18n";

const t = i18n.global.t;

/** Color bucket of an app: health comes from the API, the page only picks the color */
export type AppTone = "ok" | "warn" | "bad" | "off";

const HEALTH_TONE: Record<string, AppTone> = {
  OK: "ok",
  STALE: "warn",
  ERROR: "bad",
  STOPPED: "bad",
  MAINTENANCE: "off",
};
/** Unknown health (e.g. a legacy app) counts as "off" */
export const healthTone = (a: Pick<AppStatusItem, "health">): AppTone => HEALTH_TONE[a.health] ?? "off";

export const BADGE_TONE: Record<AppTone, BadgeTone> = {
  ok: "success",
  warn: "warning",
  bad: "danger",
  off: "neutral",
};

/** 1.307 → "1.3 วิ", 0.4 → "400 ms", 312 → "5 นาที 12 วิ" */
export function durText(sec: number | null | undefined) {
  if (sec == null) return "-";
  if (sec < 1) return t("appStatus.unit.ms", { n: Math.round(sec * 1000) });
  if (sec < 60) return t("appStatus.unit.sec", { n: sec.toFixed(1) });
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s ? t("appStatus.unit.minSec", { m, s }) : t("appStatus.unit.min", { n: m });
}

/** 8 → "8 วิที่แล้ว", 240 → "4 นาทีที่แล้ว", ... */
export function agoText(sec: number | null | undefined) {
  if (sec == null) return "-";
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return t("appStatus.ago.sec", { n: s });
  if (s < 3600) return t("appStatus.ago.min", { n: Math.floor(s / 60) });
  if (s < 86400) return t("appStatus.ago.hour", { n: Math.floor(s / 3600) });
  return t("appStatus.ago.day", { n: Math.floor(s / 86400) });
}

/** Status pill text: app_status when healthy, else health · healthNote, plus "ช้า" for a slow job */
export function statusLabel(a: AppStatusItem) {
  return [a.health === "OK" ? a.status : a.health, a.healthNote, a.job?.slow ? t("appStatus.slow") : ""]
    .filter(Boolean)
    .join(" · ");
}

/** State of a job running inside another app (Gen FEL / Gen FEP / Transmitter) */
export function jobView(a: AppStatusItem, job: AppJob) {
  const tone: AppTone = !job.enabled ? "off" : job.needAlert ? "bad" : job.slow ? "warn" : "ok";
  const pct = a.durationSec == null || !job.cycleSec ? 0 : Math.min(100, Math.round((a.durationSec / job.cycleSec) * 100));
  const cycle = t("appStatus.unit.sec", { n: job.cycleSec });
  const generator = job.kind === "generator";
  const devices = (job.devices ?? 0).toLocaleString();
  return {
    tone,
    pct,
    cycle,
    enabled: job.enabled ? t("appStatus.job.on") : t("appStatus.job.offConfig"),
    pill: !job.enabled
      ? t("appStatus.job.off")
      : job.needAlert
        ? t("appStatus.job.noNewData", { n: job.diffMinute ?? "-" })
        : job.slow
          ? t("appStatus.job.slow")
          : t("appStatus.job.onTime"),
    barLabel: t("appStatus.job.barLabel", { cycle }),
    barValue: `${durText(a.durationSec)} / ${cycle}`,
    countLabel: generator ? t("appStatus.sheet.devicesLabel") : t("appStatus.sheet.destsLabel"),
    countValue: generator ? t("appStatus.job.devices", { n: devices }) : t("appStatus.job.dests", { n: job.dests ?? 0 }),
    count: generator
      ? t("appStatus.job.countDevices", { n: devices }) +
        (job.diffMinute != null ? t("appStatus.job.countDiff", { n: job.diffMinute }) : "")
      : t("appStatus.job.countDests", { n: job.dests ?? 0 }),
  };
}
