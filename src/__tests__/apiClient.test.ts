import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/supabaseClient", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "test-jwt-123" } } }),
    },
  },
}));

describe("Spring Boot apiClient", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8080/api/v1/");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("attaches Bearer JWT, strips trailing slash, and parses JSON responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ authenticated: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const { apiRequest, API_BASE_URL, isSpringBackendEnabled } = await import("../services/apiClient");
    expect(isSpringBackendEnabled).toBe(true);
    expect(API_BASE_URL).toBe("http://localhost:8080/api/v1");

    const res = await apiRequest<{ authenticated: boolean }>("/auth/me");
    expect(res.ok).toBe(true);
    expect(res.data?.authenticated).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/api/v1/auth/me",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ Authorization: "Bearer test-jwt-123" }),
      })
    );
  });

  it("surfaces Spring Boot ApiErrorResponse messages and handles 204 No Content", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "FORBIDDEN", message: "Tenant denied" }), {
          status: 403,
          headers: { "content-type": "application/json" },
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const { apiRequest } = await import("../services/apiClient");
    const errRes = await apiRequest("/master/analytics");
    expect(errRes.ok).toBe(false);
    expect(errRes.status).toBe(403);
    expect(errRes.code).toBe("FORBIDDEN");
    expect(errRes.error).toBe("Tenant denied");

    const delRes = await apiRequest("/cafes/c1/orders/o1", { method: "DELETE" });
    expect(delRes.ok).toBe(true);
    expect(delRes.status).toBe(204);
  });
});
