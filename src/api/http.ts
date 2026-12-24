import type { APIResponse, RefreshResponse } from './types'
import { tokenStorage } from './token'
import { i18n } from '@/i18n'

export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message)
  }
}

/** ApiError code when the API can't be reached */
export const API_UNAVAILABLE = 'API_UNAVAILABLE'
/** Bad Gateway / Service Unavailable / Gateway Timeout from the proxy in front of the API */
const GATEWAY_ERRORS = new Set([502, 503, 504])
/** `status`: HTTP status the web server answered with (0 = no answer at all) */
const apiUnavailable = (status = 0) => new ApiError(i18n.global.t('common.apiUnavailable'), status, API_UNAVAILABLE)

let onUnauthorized: () => void = () => {}
/** Called when the session can no longer be refreshed (e.g. redirect to login). */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

let onPasswordChangeRequired: () => void = () => {}
/** Called when the API answers with code PASSWORD_CHANGE_REQUIRED (e.g. redirect to change-password). */
export function setPasswordChangeRequiredHandler(handler: () => void) {
  onPasswordChangeRequired = handler
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  /** Skip the Authorization header and 401 refresh handling. */
  public?: boolean
}

let refreshing: Promise<boolean> | null = null

async function refreshToken(): Promise<boolean> {
  const refresh_token = tokenStorage.refresh
  if (!refresh_token) return false
  refreshing ??= (async () => {
    try {
      const res = await request<APIResponse<RefreshResponse>>('/auth/refresh', {
        method: 'POST',
        body: { refresh_token },
        public: true,
      })
      tokenStorage.set(res.data.access_token, res.data.refresh_token)
      return true
    } catch {
      return false
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

export async function request<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (!opts.public && tokenStorage.access) headers.Authorization = `Bearer ${tokenStorage.access}`

  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  }
  // `npm run dev:mock`: answer from src/mock (dropped from normal builds)
  let res: Response
  try {
    res =
      import.meta.env.VITE_MOCK === 'true'
        ? await (await import('@/mock')).mockFetch(path, init)
        : await fetch(BASE_URL + path, init)
  } catch {
    // No answer at all (network down, server unreachable)
    throw apiUnavailable()
  }

  if (res.status === 401 && !opts.public) {
    if (!retried && (await refreshToken())) return request<T>(path, opts, true)
    tokenStorage.clear()
    onUnauthorized()
  }

  const text = await res.text()
  let json: { success?: boolean; message?: string; code?: string } | undefined
  try {
    json = text ? JSON.parse(text) : undefined
  } catch {
    // non-JSON response
  }

  if (json?.code === 'PASSWORD_CHANGE_REQUIRED') onPasswordChangeRequired()

  // The API always answers JSON. A non-JSON body (an HTML error page, or index.html when the web
  // server doesn't forward /api at all, e.g. Nginx's "405 Not Allowed" on POST) or an empty
  // 502/503/504 came from the web server in front: the request never reached the API.
  if (!json && (text.trim() !== '' || GATEWAY_ERRORS.has(res.status))) throw apiUnavailable(res.status)

  if (!res.ok || json?.success === false) {
    throw new ApiError(json?.message || res.statusText || 'Request failed', res.status, json?.code)
  }
  return json as T
}

/** Request an endpoint wrapped in APIResponse and return its `data`. */
export async function getData<T>(path: string, opts?: RequestOptions): Promise<T> {
  const res = await request<APIResponse<T>>(path, opts)
  return res.data
}
