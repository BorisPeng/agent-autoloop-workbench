import { z } from 'zod';

const token = document.querySelector<HTMLMetaElement>('meta[name="workbench-token"]')?.content ?? '';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}, schema?: z.ZodType<T>): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      'x-workbench-token': token,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  const text = await response.text();
  let value: unknown = {};
  try {
    value = text ? JSON.parse(text) : {};
  } catch {
    value = { error: text || `服务返回 ${response.status}` };
  }
  if (!response.ok) {
    const message = typeof value === 'object' && value && 'error' in value ? String(value.error) : `请求失败（${response.status}）`;
    throw new ApiError(message, response.status);
  }
  return (schema ? schema.parse(value) : value) as T;
}

export const api = {
  get: <T>(path: string, schema?: z.ZodType<T>, signal?: AbortSignal) => request<T>(path, { signal }, schema),
  post: <T>(path: string, data?: unknown, schema?: z.ZodType<T>) =>
    request<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) }, schema),
};
