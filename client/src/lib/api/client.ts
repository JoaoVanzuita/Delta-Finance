import type { components } from './schema'

import { ApiError, isProblemDetails, parseRetryAfter, type ProblemDetails } from './problem'

/**
 * Cliente HTTP único da SPA.
 *
 * Regras:
 * - sessão exclusivamente por cookie HttpOnly (`credentials: 'include'`);
 * - CSRF por cookie `XSRF-TOKEN` + header `X-XSRF-TOKEN` em métodos mutáveis;
 * - nenhum segredo, token ou dado financeiro em `localStorage`;
 * - erros sempre como `ApiError` com `code`, `requestId` e erros por campo;
 * - 401 dispara `delta:unauthenticated` para que a camada de rotas reaja.
 */

const API_BASE = '/api/v1'
const CSRF_COOKIE = 'XSRF-TOKEN'
const CSRF_HEADER = 'X-XSRF-TOKEN'
const IDEMPOTENCY_HEADER = 'Idempotency-Key'
const UNAUTHENTICATED_EVENT = 'delta:unauthenticated'

/**
 * 401 nessas rotas é falha de credencial/CSRF, não expiração da sessão atual.
 * O evento global não pode deslogar o usuário quando ele erra a senha no login.
 */
const SESSION_BOOTSTRAP_PATHS = ['/auth/csrf', '/auth/login', '/auth/register']

function expiresSession(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? path
  return !SESSION_BOOTSTRAP_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

/**
 * Operações com replay de idempotência no backend. As demais mutações ignoram
 * `Idempotency-Key`, então o cliente só gera a chave para estes caminhos.
 */
const IDEMPOTENT_OPERATIONS: ReadonlyArray<{
  readonly method: HttpMethod
  readonly path: RegExp
}> = [
  { method: 'POST', path: /^\/transactions$/ },
  { method: 'PATCH', path: /^\/transactions\/[^/]+$/ },
  { method: 'DELETE', path: /^\/transactions\/[^/]+$/ },
  { method: 'PUT', path: /^\/transactions\/[^/]+\/analysis$/ },
  { method: 'POST', path: /^\/invoices\/[^/]+\/items$/ },
  { method: 'PATCH', path: /^\/invoice-items\/[^/]+$/ },
  { method: 'DELETE', path: /^\/invoice-items\/[^/]+$/ },
  { method: 'POST', path: /^\/invoices\/[^/]+\/payments$/ },
  { method: 'POST', path: /^\/invoices\/[^/]+\/payment-pairs\/decision$/ },
  { method: 'POST', path: /^\/transactions\/category-batches\/preview$/ },
  { method: 'POST', path: /^\/transactions\/category-batches\/[^/]+\/apply$/ },
  { method: 'POST', path: /^\/transactions\/category-batches\/[^/]+\/undo$/ },
  { method: 'POST', path: /^\/categorization-rules$/ },
  { method: 'PATCH', path: /^\/categorization-rules\/[^/]+$/ },
  { method: 'DELETE', path: /^\/categorization-rules\/[^/]+$/ },
  { method: 'POST', path: /^\/categorization-rules\/[^/]+\/preview$/ },
  { method: 'POST', path: /^\/categorization-rules\/[^/]+\/revert$/ },
  { method: 'PUT', path: /^\/recurring\/settings$/ },
  { method: 'POST', path: /^\/recurring\/rules$/ },
  { method: 'PATCH', path: /^\/recurring\/rules\/[^/]+$/ },
  { method: 'POST', path: /^\/recurring\/rules\/[^/]+\/lifecycle$/ },
  { method: 'POST', path: /^\/recurring\/occurrences\/[^/]+\/(matches|ignore|decision)$/ },
  { method: 'POST', path: /^\/recurring\/matches\/[^/]+\/undo$/ },
]

/** Indica se a operação aceita `Idempotency-Key` no backend. */
export function usesIdempotency(method: HttpMethod, path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? path
  return IDEMPOTENT_OPERATIONS.some(
    (operation) => operation.method === method && operation.path.test(pathname),
  )
}

export type ApiSchemas = components['schemas']
export type User = ApiSchemas['User']

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

interface RequestOptions {
  readonly method?: HttpMethod
  readonly body?: unknown
  readonly headers?: HeadersInit
  readonly signal?: AbortSignal
  /** Reutiliza a chave de uma intenção já enviada, inclusive após resposta perdida. */
  readonly idempotencyKey?: string
}

let csrfBootstrap: Promise<void> | null = null
let sessionEstablished = false

/**
 * Marca que existe uma sessão conhecida. O evento de sessão expirada só é
 * emitido nesse caso: a sondagem inicial de `/auth/me` para visitante anônimo
 * não deve exibir "sessão expirada".
 */
export function markSessionEstablished(): void {
  sessionEstablished = true
}

export function markSessionCleared(): void {
  sessionEstablished = false
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null
  }
  const prefix = `${name}=`
  for (const part of document.cookie.split(';')) {
    const entry = part.trim()
    if (entry.startsWith(prefix)) {
      return decodeURIComponent(entry.slice(prefix.length))
    }
  }
  return null
}

async function fetchCsrfToken(): Promise<void> {
  const response = await fetch(`${API_BASE}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok && response.status !== 204) {
    throw new ApiError(
      response.status,
      'CSRF_BOOTSTRAP_FAILED',
      'Não foi possível preparar a proteção CSRF.',
    )
  }
}

/** Garante que o cookie CSRF exista antes de uma mutação. */
export async function ensureCsrfToken(): Promise<void> {
  if (readCookie(CSRF_COOKIE)) {
    return
  }
  if (!csrfBootstrap) {
    csrfBootstrap = fetchCsrfToken().finally(() => {
      csrfBootstrap = null
    })
  }
  await csrfBootstrap
}

/** Renova o cookie CSRF (após logout ou token inválido). */
export async function refreshCsrfToken(): Promise<void> {
  csrfBootstrap = fetchCsrfToken().finally(() => {
    csrfBootstrap = null
  })
  await csrfBootstrap
}

async function toApiError(response: Response): Promise<ApiError> {
  const retryAfterSeconds = parseRetryAfter(response.headers.get('Retry-After'))
  const contentType = response.headers.get('content-type') ?? ''
  let problem: ProblemDetails | undefined

  if (contentType.includes('json') || contentType.includes('problem')) {
    try {
      const parsed: unknown = await response.json()
      if (isProblemDetails(parsed)) {
        problem = parsed
      }
    } catch {
      problem = undefined
    }
  }

  return new ApiError(
    response.status,
    problem?.code ?? `HTTP_${response.status}`,
    problem?.detail ?? problem?.title ?? 'Não foi possível concluir a operação.',
    {
      requestId: problem?.requestId ?? response.headers.get('X-Request-Id') ?? undefined,
      fieldErrors: problem?.errors,
      retryAfterSeconds,
      problem,
    },
  )
}

async function sendWithMeta<T>(
  path: string,
  options: RequestOptions,
  idempotencyKey?: string,
): Promise<ApiResponse<T>> {
  const method = options.method ?? 'GET'
  const unsafe = method !== 'GET'
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')

  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  if (unsafe) {
    const token = readCookie(CSRF_COOKIE)
    if (token) {
      headers.set(CSRF_HEADER, token)
    }
    if (idempotencyKey) {
      headers.set(IDEMPOTENCY_HEADER, idempotencyKey)
    }
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (cause) {
    throw ApiError.network(cause)
  }

  if (!response.ok) {
    const error = await toApiError(response)
    if (
      error.status === 401 &&
      sessionEstablished &&
      expiresSession(path) &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT))
    }
    throw error
  }

  if (response.status === 204) {
    return { data: undefined as T, headers: response.headers }
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('json')) {
    return { data: (await response.text()) as unknown as T, headers: response.headers }
  }
  return { data: (await response.json()) as T, headers: response.headers }
}

/** Baixa um recurso binário (ex.: ZIP de exportação) com tratamento de erro da API. */
async function download(path: string): Promise<Blob> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/zip' },
    })
  } catch (cause) {
    throw ApiError.network(cause)
  }

  if (!response.ok) {
    const error = await toApiError(response)
    if (
      error.status === 401 &&
      sessionEstablished &&
      expiresSession(path) &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT))
    }
    throw error
  }
  return response.blob()
}

export interface ApiResponse<T> {
  readonly data: T
  readonly headers: Headers
}

export async function apiRequestWithMeta<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const method = options.method ?? 'GET'
  const unsafe = method !== 'GET'
  // Uma chave por operação crítica; o mesmo valor é reutilizado no retry de CSRF e pode ser
  // fornecido pelo chamador para retomar a mesma intenção após resposta perdida. A chave nunca vai
  // para storage.
  const idempotencyKey = usesIdempotency(method, path)
    ? (options.idempotencyKey ?? newIdempotencyKey())
    : undefined

  if (unsafe) {
    await ensureCsrfToken()
  }

  try {
    return await sendWithMeta<T>(path, options, idempotencyKey)
  } catch (error) {
    // Token CSRF expirado/rotacionado: renova uma vez e repete a mutação com a mesma chave.
    if (unsafe && error instanceof ApiError && error.code === 'CSRF_INVALID') {
      await refreshCsrfToken()
      return sendWithMeta<T>(path, options, idempotencyKey)
    }
    throw error
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await apiRequestWithMeta<T>(path, options)).data
}

/**
 * Gera uma chave de intenção opaca.
 *
 * `crypto.randomUUID` só existe em contexto seguro; o fallback mantém o fluxo
 * de lançamento utilizável na LAN via HTTP.
 */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 18)}`
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => apiRequest<T>(path, { method: 'GET', signal }),
  getWithMeta: <T>(path: string, signal?: AbortSignal) =>
    apiRequestWithMeta<T>(path, { method: 'GET', signal }),
  post: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    apiRequest<T>(path, { method: 'POST', body, idempotencyKey }),
  put: <T>(path: string, body?: unknown, headers?: HeadersInit) =>
    apiRequest<T>(path, { method: 'PUT', body, headers }),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string, headers?: HeadersInit) =>
    apiRequest<T>(path, { method: 'DELETE', headers }),
  download: (path: string) => download(path),
}

export { UNAUTHENTICATED_EVENT }
