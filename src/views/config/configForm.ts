/**
 * Shared logic of the System Configuration pages (App / Category / Destination / DestinationSchedule).
 * The four designs run the same engine and differ only in their page definition: the filter, the
 * columns and the fields of the edit sheet. Each page passes ConfigField[] to ConfigEditSheet.
 */
import type { ConfigDiff, ConfigRow } from "@/api";

type Translate = (key: string, params?: Record<string, unknown>) => string;

/** How a field shows in the edit sheet: ro = grey read-only value, view = dashed box (multi-line / JSON) */
export type FieldKind = "ro" | "text" | "number" | "select" | "bool" | "json" | "view";

export interface ConfigField<R> {
  /** Row property; also the key sent in the PATCH */
  key: string;
  label: string;
  kind: FieldKind;
  mono?: boolean;
  /** Characters (text / json) or the highest value (number) */
  max?: number;
  min?: number;
  /** Lines of a json textarea */
  rows?: number;
  /** select: the values to pick from */
  options?: string[];
  /** bool: labels of false / true */
  boolLabels?: [string, string];
  /** Grey line under the field */
  hint?: string;
  /** Orange note for the value being typed (e.g. what switching off does) */
  warn?: (row: R, value: string) => string;
  /** Blue note for the value being typed */
  info?: (row: R, value: string) => string;
  /** Extra check of a parsed value; returns the API-style error or null */
  validate?: (row: R, value: unknown) => string | null;
  /** view: text instead of the raw value */
  show?: (row: R) => string;
}

/** The reset-to-default button of the sheet; disabled when the config already is the default */
export interface ConfigReset {
  /** e.g. "master_gateway" / "tmId 1" */
  id: string;
  /** e.g. "/config/apps/master_gateway/reset" */
  url: string;
  /** Audit action, e.g. APP_CONFIG_RESET */
  audit: string;
  /** Name for the done message */
  name: string;
  disabled: boolean;
  run: () => Promise<unknown>;
}

/** Leaf values by dotted path; an empty object / array is a leaf */
export function leaves(o: unknown, pre = "", out: Record<string, unknown> = {}) {
  if (o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length) {
    for (const [k, v] of Object.entries(o)) leaves(v, pre ? `${pre}.${k}` : k, out);
  } else if (pre) out[pre] = o;
  return out;
}

/** Keys of the default that `cfg` doesn't have (the API refuses to drop them) */
export function missingKeys(row: ConfigRow, cfg: unknown) {
  const c = leaves(cfg ?? {});
  return Object.keys(leaves(row.defaultConfig ?? {})).filter((k) => !(k in c));
}

/** Preview while typing (the API's diffs only cover the saved config): key (default → typed) */
function diffPreview(row: ConfigRow, cfg: unknown, t: Translate) {
  const d = leaves(row.defaultConfig ?? {});
  const out: string[] = [];
  for (const [k, v] of Object.entries(leaves(cfg ?? {}))) {
    if (!(k in d)) out.push(`${k} ${t("cfg.diff.added")}`);
    else if (v !== "***" && JSON.stringify(v) !== JSON.stringify(d[k]))
      out.push(`${k} (${JSON.stringify(d[k])} → ${JSON.stringify(v)})`);
  }
  return out;
}

/** One diff from the API: key (default → current) · (เพิ่ม) · (ค่าลับ · เปลี่ยน) */
export function diffText(x: ConfigDiff, t: Translate) {
  if (x.added) return `${x.key} ${t("cfg.diff.added")}`;
  if (x.secret) return `${x.key} ${t("cfg.diff.secret")}`;
  return `${x.key} (${JSON.stringify(x.default)} → ${JSON.stringify(x.current)})`;
}

/** Reset does nothing when the config equals the default and has every default key */
export const isDefault = (row: ConfigRow) =>
  !row.configInvalid && row.diffs != null && row.diffs.length === 0 && missingKeys(row, row.config).length === 0;

export const jsonText = (v: unknown) => (v == null ? "" : typeof v === "string" ? v : JSON.stringify(v, null, 2));
const len = (s: string) => Array.from(s).length;

const rowValue = <R>(row: R, key: string) => (row as Record<string, unknown>)[key];

/** Text of a field before any edit (what the input starts with) */
export function initialText<R>(f: ConfigField<R>, row: R, t: Translate): string {
  const v = rowValue(row, f.key);
  if (f.kind === "bool") return v ? "true" : "false";
  if (f.kind === "view") return f.show ? f.show(row) : v == null ? "-" : jsonText(v);
  if (f.kind === "json") return rowValue(row, `${f.key}Invalid`) ? t("cfg.json.invalidText") : jsonText(v);
  return v == null ? "" : String(v);
}

/** Read-only value on one line, "-" when empty */
export const readOnlyText = <R>(f: ConfigField<R>, row: R, t: Translate) =>
  initialText(f, row, t).replace(/\s+/g, " ") || "-";

/** Client check before the PATCH, with the API's English messages; null = fine */
export function checkField<R>(f: ConfigField<R>, text: string, row: R, t: Translate): string | null {
  const v = text.trim();
  if (f.kind === "json") {
    let o: unknown;
    try {
      o = JSON.parse(v);
    } catch {
      return t("cfg.err.json", { k: f.key });
    }
    if (o === null || typeof o !== "object") return t("cfg.err.object", { k: f.key });
    if (f.max && len(JSON.stringify(o)) > f.max) return t("cfg.err.tooLong", { k: f.key, max: f.max });
    return f.validate ? f.validate(row, o) : null;
  }
  if (f.kind === "number") {
    const n = Number(v);
    if (!/^[0-9]+$/.test(v) || n < (f.min ?? 0) || n > (f.max ?? Number.MAX_SAFE_INTEGER))
      return t("cfg.err.range", { k: f.key, min: f.min ?? 0, max: f.max ?? "" });
    return f.validate ? f.validate(row, n) : null;
  }
  if (f.max && len(v) > f.max) return t("cfg.err.tooLong", { k: f.key, max: f.max });
  return f.validate && v !== "" ? f.validate(row, v) : null;
}

/** The PATCH value of a checked field: JSON parsed, numbers, booleans, "" = null */
export function parseField<R>(f: ConfigField<R>, text: string): unknown {
  const v = text.trim();
  if (f.kind === "json") return JSON.parse(v);
  if (f.kind === "number") return Number(v);
  if (f.kind === "bool") return v === "true";
  return v === "" ? null : v;
}

/** The config field every config page shares: JSON, warns about a broken stored JSON, previews the diff */
export function configJsonField<R extends ConfigRow>(
  t: Translate,
  o: { key?: string; label: string; max: number; rows: number; hint?: string },
): ConfigField<R> {
  return {
    key: o.key ?? "config",
    label: o.label,
    kind: "json",
    max: o.max,
    rows: o.rows,
    hint: o.hint ?? t("cfg.json.hint"),
    warn: (r) => (r.configInvalid ? t("cfg.json.warnInvalid") : ""),
    info: (r, v) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(v);
      } catch {
        return "";
      }
      if (missingKeys(r, parsed).length) return "";
      const d = diffPreview(r, parsed, t);
      return d.length ? t("cfg.json.infoDiff", { list: d.join(" · ") }) : "";
    },
    validate: (r, parsed) => {
      const m = missingKeys(r, parsed);
      return m.length ? t("cfg.err.missing", { keys: m.join(", ") }) : null;
    },
  };
}

/** The read-only default config, shown in a dashed box */
export const defaultConfigField = <R>(label: string): ConfigField<R> => ({ key: "defaultConfig", label, kind: "view" });
