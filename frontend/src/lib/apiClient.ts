/**
 * Typed HTTP helper for communicating with our PHP 8.2 /api/* endpoints.
 * Automatically sends HttpOnly session cookies and attaches X-CSRF-Token on mutations.
 */

export interface ApiErrorPayload {
  ok: false
  error: {
    code: string
    message: string
  }
}

export class ApiRequestError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'ApiRequestError'
    this.code = code
    this.status = status
  }
}

let inMemoryCsrfToken: string | null = null

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase()
  const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS'

  const response = await fetch(path, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(isMutation && inMemoryCsrfToken ? { 'X-CSRF-Token': inMemoryCsrfToken } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  })

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    throw new ApiRequestError(
      'NON_JSON_RESPONSE',
      `Server returned HTTP ${response.status} without JSON. Is the PHP server running on port 8080?`,
      response.status,
    )
  }

  const data = (await response.json()) as T | ApiErrorPayload
  if (!response.ok || (typeof data === 'object' && data !== null && 'ok' in data && data.ok === false)) {
    const err = data as ApiErrorPayload
    throw new ApiRequestError(
      err?.error?.code ?? 'REQUEST_FAILED',
      err?.error?.message ?? `HTTP ${response.status}`,
      response.status,
    )
  }

  return data as T
}
