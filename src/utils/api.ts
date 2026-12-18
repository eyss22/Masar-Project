import { extractCookieValue, isStateChangingMethod, resolveApiUrl } from './apiHelpers';

export class ApiError extends Error {
  status: number;
  code: string;
  data: Record<string, unknown>;

  constructor(status: number, code: string, data: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

const TOKEN_STORAGE_KEY = 'masar_sanctum_token';

function getApiBase(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_API_BASE_URL ?? '').trim();
}

export function getApiUrl(path: string): string {
  return resolveApiUrl(path, getApiBase());
}

function getStoredToken(): string | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access restriction
  }
}

async function ensureSanctumCsrfCookie(apiBase: string): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  let token = extractCookieValue(document.cookie, 'XSRF-TOKEN');
  if (!token && apiBase) {
    try {
      await fetch(resolveApiUrl('/sanctum/csrf-cookie', apiBase), {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      token = extractCookieValue(document.cookie, 'XSRF-TOKEN');
    } catch {
      // Fallback safely if endpoint is Express same-origin without /sanctum/csrf-cookie
    }
  }
  return token;
}

export async function apiFetch<T = Record<string, unknown>>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
    retry?: boolean;
  } = {}
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError(0, 'network_offline');
  }

  const apiBase = getApiBase();
  const targetUrl = resolveApiUrl(url, apiBase);
  const method = (options.method ?? 'GET').toUpperCase();
  const canRetry = method === 'GET' && options.retry !== false;
  const maxAttempts = canRetry ? 2 : 1;
  const timeoutMs = options.timeoutMs ?? 25000;

  let lastError: ApiError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const bearer = getStoredToken();
    if (bearer && apiBase) {
      headers.Authorization = `Bearer ${bearer}`;
    }

    if (isStateChangingMethod(method)) {
      const xsrf = await ensureSanctumCsrfCookie(apiBase);
      if (xsrf) {
        headers['X-XSRF-TOKEN'] = xsrf;
      }
    }

    try {
      const res = await fetch(targetUrl, {
        method,
        headers,
        credentials: 'include',
        signal: controller.signal,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });

      const contentType = res.headers.get('content-type') || '';
      let data: Record<string, unknown> = {};
      if (contentType.includes('application/json')) {
        data = (await res.json()) as Record<string, unknown>;
      }

      if (!res.ok) {
        if (res.status === 401) {
          setStoredToken(null);
        }
        throw new ApiError(res.status, String(data.error ?? `http_${res.status}`), data);
      }

      if (url.endsWith('/auth/logout')) {
        setStoredToken(null);
      } else if (typeof data.token === 'string' && data.token) {
        setStoredToken(data.token);
      }

      return data as T;
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }
      const mapped =
        err instanceof DOMException && err.name === 'AbortError'
          ? new ApiError(0, 'request_timeout')
          : new ApiError(0, 'network_error');
      lastError = mapped;

      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      throw mapped;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new ApiError(0, 'network_error');
}
