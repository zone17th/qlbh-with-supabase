import type { ApiResponse, PagedData } from "../types/models";
import { toQuery } from "../utils/format";
import { supabase } from "../shared/auth/supabase";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export class ApiError extends Error {
  readonly code?: string;
  readonly orders?: string[];
  readonly status: number;

  constructor(
    message: string,
    status: number,
    payload: (ApiResponse<unknown> & { code?: string; orders?: string[] }) | null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = payload?.code;
    this.orders = payload?.orders;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers: Record<string, string> = {};
  if (data.session?.access_token) {
    headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => null) as
    | (ApiResponse<T> & { code?: string; orders?: string[] })
    | null;
  if (!response.ok || !payload?.success) {
    if (response.status === 401) {
      await supabase.auth.signOut();
    }
    throw new ApiError(payload?.message ?? `HTTP ${response.status}`, response.status, payload);
  }
  return payload.data;
}

export const api = {
  get<T>(path: string, params?: Record<string, string | number | boolean | null | undefined>) {
    return request<T>(`${path}${params ? toQuery(params) : ""}`);
  },
  post<T>(path: string, body?: unknown) {
    return request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
  },
  put<T>(path: string, body?: unknown) {
    return request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}) });
  },
  patch<T>(path: string, body?: unknown) {
    return request<T>(path, { method: "PATCH", body: JSON.stringify(body ?? {}) });
  },
  delete<T>(path: string) {
    return request<T>(path, { method: "DELETE" });
  },
};

export type PageParams = {
  page?: number;
  size?: number;
  keyword?: string;
};

export type PageResult<T> = PagedData<T>;
