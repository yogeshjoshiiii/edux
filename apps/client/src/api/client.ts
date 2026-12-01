import { getApiBaseUrl } from '@/src/auth/AuthContext';

export async function apiRequest<T>(
  path: string,
  accessToken: string,
  decode: (value: unknown) => T,
  init: RequestInit = {},
): Promise<T> {
  const isMultipart =
    typeof FormData !== 'undefined' && init.body instanceof FormData;
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(init.body && !isMultipart
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...init.headers,
    },
  });
  const body: unknown = await response.json();

  if (!response.ok) {
    const message =
      typeof body === 'object' &&
      body !== null &&
      'message' in body &&
      typeof body.message === 'string'
        ? body.message
        : 'The request could not be completed.';
    throw new Error(message);
  }

  return decode(body);
}

export function decodeObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('The server returned an invalid response.');
  }

  return value as Record<string, unknown>;
}

export function decodeString(value: unknown, key: string): string {
  const record = decodeObject(value);
  const result = record[key];
  if (typeof result !== 'string') {
    throw new Error('The server returned an invalid response.');
  }

  return result;
}
