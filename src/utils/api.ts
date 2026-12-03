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

  const method = (options.method ?? 'GET').toUpperCase();
  const canRetry = method === 'GET' && options.retry !== false;
  const maxAttempts = canRetry ? 2 : 1;
  const timeoutMs = options.timeoutMs ?? 25000;

  let lastError: ApiError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    try {
      const res = await fetch(url, {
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
        throw new ApiError(res.status, String(data.error ?? `http_${res.status}`), data);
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
