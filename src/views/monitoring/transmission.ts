import type { TransProxyLine } from "@/api";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";
import { proxyLineState } from "./lastStatus";

/** Per-line status (same rules as Proxy last status) */
export type LineStatus = "SENT" | "WAIT" | "LAG" | "FAIL" | "NEVER";

/** Badge tone per line status, as in the design (ok / warn / bad / mute) */
export const LINE_TONE: Record<LineStatus, BadgeTone> = {
  SENT: "success",
  WAIT: "warning",
  LAG: "danger",
  FAIL: "danger",
  NEVER: "neutral",
};

/** Lag at or above this many minutes = LAG */
export const LAG_MIN = 10;

/** recordTime within this many seconds = Online */
export const ONLINE_SEC = 300;

const API_STATUS: Record<string, LineStatus> = {
  SENT: "SENT",
  WAIT: "WAIT",
  PENDING: "WAIT",
  LAG: "LAG",
  FAIL: "FAIL",
  FAILED: "FAIL",
  NEVER: "NEVER",
};

/** status / lagSec from the API; worked out here only when the API leaves them out */
export function lineState(p: TransProxyLine) {
  const type = p.tmType ?? p.typeLocation ?? "";
  const isLocation = !type || type.toLowerCase() === "location";
  const fallback = proxyLineState(
    { ...p, typeLocation: isLocation ? "location" : "event", status: undefined },
    LAG_MIN,
  );
  const status: LineStatus =
    API_STATUS[String(p.status ?? "").toUpperCase()] ??
    API_STATUS[fallback.state];
  const lag = !isLocation ? null : p.lagSec !== undefined ? p.lagSec : fallback.lag;
  return { status, lag, isLocation, type };
}

/** swipeType: 1 = card in · 2 = card out · 0 / null = none (cleared on engine on / off) */
export const SWIPE_IN = 1;
export const SWIPE_OUT = 2;

/** driveInfo parts: JSON { track1_data, track2_data, track3_data }; raw text when it is not */
export function parseDrive(txt: string | null | undefined) {
  if (!txt) return null;
  let o: unknown;
  try {
    o = JSON.parse(txt);
  } catch {
    return { raw: txt };
  }
  if (!o || typeof o !== "object") return { raw: txt };
  const j = o as Record<string, unknown>;
  const out: { raw: string; name?: string; id?: string; exp?: string; lic?: string } =
    { raw: txt };
  // track1: ^SURNAME$FIRST$TITLE^^
  const m = /\^([^$]*)\$([^$]*)\$([^^]*)\^/.exec(String(j.track1_data ?? ""));
  if (m) out.name = `${m[3]} ${m[2]} ${m[1]}`.trim();
  // track2: card number=YYMM...
  const t2 = String(j.track2_data ?? "").replace(/^[;%]/, "");
  const eq = t2.indexOf("=");
  if (eq > 0) {
    const card = t2.slice(0, eq).replace(/\D/g, "");
    if (card.length >= 13) out.id = card.slice(-13);
    const ym = t2.slice(eq + 1, eq + 5);
    if (/^\d{4}$/.test(ym)) out.exp = `${ym.slice(0, 2)}/${ym.slice(2, 4)}`;
  }
  const t3 = String(j.track3_data ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (t3.length) out.lic = t3.join(" ");
  return out;
}

/** Up to `max` serials from free text: split on new lines / commas / spaces, duplicates dropped (case-insensitive) */
export function parseSerials(txt: string) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of txt.split(/[\s,]+/)) {
    const s = raw.trim();
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out;
}
