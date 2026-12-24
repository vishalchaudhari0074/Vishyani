import { supabase } from "./supabaseClient";

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");
export const isSpringBackendEnabled = API_BASE_URL.length > 0;

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  code?: string;
}

const REQUEST_TIMEOUT_MS = 15000;

async function getBearerToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token || null;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    formData?: FormData;
    auth?: boolean;
    headers?: Record<string, string>;
  } = {}
): Promise<ApiResult<T>> {
  if (!isSpringBackendEnabled) {
    return { ok: false, status: 0, error: "Spring Boot API URL is not configured." };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = { ...(options.headers || {}) };
    if (options.auth !== false) {
      const token = await getBearerToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    let requestBody: BodyInit | undefined;
    if (options.formData) {
      requestBody = options.formData;
    } else if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      requestBody = JSON.stringify(options.body);
    }

    const res = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      method: options.method || "GET",
      headers,
      body: requestBody,
      signal: controller.signal,
    });

    if (res.status === 204) {
      return { ok: true, status: 204 };
    }

    const contentType = res.headers.get("content-type") || "";
    const parsed = contentType.includes("application/json") ? await res.json().catch(() => null) : null;

    if (!res.ok) {
      const msg =
        (parsed && typeof parsed.message === "string" && parsed.message) ||
        (parsed && typeof parsed.error === "string" && parsed.error) ||
        `Request failed (${res.status})`;
      return {
        ok: false,
        status: res.status,
        error: msg,
        code: parsed?.code,
        data: parsed as T | undefined,
      };
    }

    return { ok: true, status: res.status, data: parsed as T };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, status: 408, error: "Request timed out. Please try again." };
    }
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Network error contacting API server.",
    };
  } finally {
    window.clearTimeout(timeout);
  }
}
