import { deviceApi, type DestinationInfoResponse, type RegistrationInfo } from "@/api";
import type { BadgeTone } from "@/components/ui/StatusBadge.vue";

export const isPrimitive = (v: unknown) => v == null || ["string", "number", "boolean"].includes(typeof v);

/**
 * Data to register with: config defaults, overwritten by what was sent last,
 * overwritten by what the system builds from master now
 */
export const registerBase = (info: RegistrationInfo): Record<string, unknown> => ({
  ...(info.defaults ?? {}),
  ...(info.payload ?? {}),
  ...(info.system ?? {}),
});

/**
 * Register info for a device. With fromMId (Duplicate), what the user filled comes from
 * that device's registration, while the system data and defaults are the new device's.
 */
export async function loadRegisterInfo(mId: number, proxyCode: string, fromMId?: number) {
  if (fromMId == null || fromMId === mId) return deviceApi.registerInfo(mId, proxyCode);
  const [from, to] = await Promise.all([deviceApi.registerInfo(fromMId, proxyCode), deviceApi.registerInfo(mId, proxyCode)]);
  return { ...to, payload: from.payload };
}

/** A field the user fills: one of the destination's config fields with a plain value (nested values are only sent along) */
export const isFormField = (info: RegistrationInfo, key: string) =>
  !!info.defaults && key in info.defaults && !(key in (info.system ?? {})) && isPrimitive(registerBase(info)[key]);

/** The register dialog has fields to fill */
export const hasFormFields = (info: RegistrationInfo) => Object.keys(registerBase(info)).some((k) => isFormField(info, k));

/**
 * How a proxy is opened / closed:
 * - api:  register at the destination, REMOVE calls its API
 * - reg:  register at the destination, REMOVE only stops sending
 * - none: OPEN / CLOSE in this system, no API call
 */
export type Kind = "api" | "reg" | "none";

/** Tag color of each kind (blue / amber / grey, as in the design) */
export const KIND_TONE: Record<Kind, BadgeTone> = {
  api: "primary",
  reg: "warning",
  none: "neutral",
};

export function kindOf(p: DestinationInfoResponse): Kind {
  if (p.registerType !== "API") return "none";
  return p.canRemove ? "api" : "reg";
}

export interface Dest {
  proxyCode: string;
  kind: Kind;
  lines: string[];
  /** Names of the GPS models this proxy supports */
  models: string[];
  /** The device's GPS model is in this proxy's ProxyDeviceType */
  supported: boolean;
  active: boolean;
  registered: boolean;
}

export const supports = (p: DestinationInfoResponse, gpsModelCode: number) =>
  (p.models ?? []).some((m) => m.gpsModelCode === gpsModelCode);
