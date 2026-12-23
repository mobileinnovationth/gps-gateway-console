/** Shared pieces of the mock API (see ./index.ts). */
export type Json = unknown;
export interface Ctx {
  method: string;
  path: string;
  query: URLSearchParams;
  body: any;
}
export class MockReply {
  constructor(
    public status: number,
    public body: Json,
  ) {}
}
export type Handler = (ctx: Ctx, params: string[]) => Json | MockReply;
/** [METHOD, path regex, handler]; regex groups are passed as params */
export type Route = [string, RegExp, Handler];

export const ok = <T>(data: T, extra: object = {}) => ({ success: true, code: "SUCCESS", message: "OK", data, ...extra });
export const msg = (message = "OK") => ({ success: true, code: "SUCCESS", message });
export const fail = (status: number, message: string, code = "ERROR") =>
  new MockReply(status, { success: false, code, message });
