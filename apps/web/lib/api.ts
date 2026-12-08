import { errorMessage } from './messages';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown,
  ) {
    super(message);
  }
}

type Options = { method?: string; body?: unknown; form?: FormData };

/**
 * Calls the API on the same origin, so the httpOnly session cookie goes along by itself.
 * Throws ApiError with a Ukrainian message; returns undefined for 204.
 */
export async function api<T>(path: string, { method, body, form }: Options = {}): Promise<T> {
  const json = body !== undefined;
  const res = await fetch(`/api${path}`, {
    method: method ?? (json || form ? 'POST' : 'GET'),
    headers: json ? { 'Content-Type': 'application/json' } : undefined,
    body: form ?? (json ? JSON.stringify(body) : undefined),
    cache: 'no-store',
  }).catch(() => {
    throw new ApiError(0, errorMessage(0, null), null);
  });
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(res.status, data), data);
  return data as T;
}
