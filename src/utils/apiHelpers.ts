export function resolveApiUrl(path: string, apiBase = ''): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const cleanBase = apiBase.trim().replace(/\/+$/, '');
  if (!cleanBase) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${normalizedPath}`;
}

export function extractCookieValue(cookieHeader: string, name: string): string | null {
  if (!cookieHeader) {
    return null;
  }
  const prefix = `${name}=`;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const raw = trimmed.slice(prefix.length);
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

export function isStateChangingMethod(method: string): boolean {
  const upper = method.toUpperCase();
  return upper !== 'GET' && upper !== 'HEAD' && upper !== 'OPTIONS';
}
