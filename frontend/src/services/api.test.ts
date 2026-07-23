import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../shared/auth/supabase", () => ({
  supabase: {
    auth: authMocks,
  },
}));

describe("api client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: "access-token" } },
      error: null,
    });
    authMocks.signOut.mockResolvedValue({ error: null });
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ success: true, data: { ok: true } }),
    }) as typeof fetch;
  });

  it("api.get attaches the bearer token", async () => {
    const { api } = await import("./api");

    await api.get("/products");

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/products"), {
      headers: expect.objectContaining({
        Authorization: "Bearer access-token",
      }),
    });
  });

  it("api.get does not include Content-Type when there is no body", async () => {
    const { api } = await import("./api");

    await api.get("/products");

    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(init?.headers).not.toHaveProperty("Content-Type");
  });

  it("api.post attaches Authorization and JSON Content-Type", async () => {
    const { api } = await import("./api");

    await api.post("/products", { name: "Phone" });

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/products"), {
      method: "POST",
      body: JSON.stringify({ name: "Phone" }),
      headers: {
        Authorization: "Bearer access-token",
        "Content-Type": "application/json",
      },
    });
  });

  it("signs out on 401 and throws the API message when present", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ success: false, message: "Please login again" }),
    }) as typeof fetch;
    const { api } = await import("./api");

    await expect(api.get("/products")).rejects.toThrow("Please login again");
    expect(authMocks.signOut).toHaveBeenCalled();
  });

  it("preserves structured API error fields", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: () =>
        Promise.resolve({
          success: false,
          message: "Linked orders",
          code: "IMPORT_PRICE_LINKED_ORDERS",
          orders: ["ORD-001"],
        }),
    }) as typeof fetch;
    const { api } = await import("./api");

    await expect(api.put("/inventory/transactions/10", {})).rejects.toMatchObject({
      code: "IMPORT_PRICE_LINKED_ORDERS",
      message: "Linked orders",
      orders: ["ORD-001"],
      status: 409,
    });
  });
});
