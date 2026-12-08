/**
 * Centralized API Client for ZKC India Enterprise HRMS.
 *
 * Security guarantees:
 * - Access JWT is stored strictly in JS memory (never in localStorage or sessionStorage).
 * - Refresh token is managed via HttpOnly cookie + /api/v1/auth/refresh rotation.
 * - Includes X-Requested-With header for CSRF protection on cookie-backed auth calls.
 */

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export interface ApiErrorResult {
  ok: false;
  status: number;
  error: string;
}

export interface ApiSuccessResult<T> {
  ok: true;
  status: number;
  data: T;
}

export type ApiResult<T> = ApiSuccessResult<T> | ApiErrorResult;

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        inMemoryAccessToken = null;
        return null;
      }
      const data = await res.json();
      if (typeof data?.accessToken === 'string' && data.accessToken) {
        inMemoryAccessToken = data.accessToken;
        return data.accessToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest<T = unknown>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
    retryOnUnauthorized?: boolean;
  } = {}
): Promise<ApiResult<T>> {
  const { method = 'GET', body, skipAuth = false, retryOnUnauthorized = true } = options;

  const buildHeaders = (token: string | null): Record<string, string> => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (!skipAuth && token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  try {
    let response = await fetch(url, {
      method,
      credentials: 'include',
      headers: buildHeaders(inMemoryAccessToken),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (response.status === 401 && !skipAuth && retryOnUnauthorized) {
      const nextToken = await refreshAccessToken();
      if (nextToken) {
        response = await fetch(url, {
          method,
          credentials: 'include',
          headers: buildHeaders(nextToken),
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      }
    }

    const contentType = response.headers.get('content-type') || '';
    const parsed = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    if (!response.ok) {
      const errMsg =
        (parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : undefined) || `Request failed with status ${response.status}`;
      return { ok: false, status: response.status, error: errMsg };
    }

    return { ok: true, status: response.status, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Network error communicating with HRMS server.',
    };
  }
}

export async function fetchAuthenticatedBlob(url: string): Promise<Blob | null> {
  try {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (inMemoryAccessToken) {
      headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    let res = await fetch(url, { credentials: 'include', headers });
    if (res.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        headers.Authorization = `Bearer ${refreshed}`;
        res = await fetch(url, { credentials: 'include', headers });
      }
    }
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

export async function syncCollectionToServer(collectionKey: string, data: unknown): Promise<void> {
  if (!inMemoryAccessToken) return;
  await apiRequest(`/api/v1/collections/${encodeURIComponent(collectionKey)}`, {
    method: 'PUT',
    body: { data },
  });
}
