import { describe, expect, it } from "vitest";

import { canManageUsers, hasPermission, type UserProfile } from "./permissions";

function profile(overrides: Partial<UserProfile>): UserProfile {
  return {
    id: "user-1",
    email: "user@example.com",
    role: "staff",
    full_name: null,
    date_of_birth: null,
    permissions: {},
    ...overrides,
  };
}

describe("permissions", () => {
  it("allows managers to read statistics", () => {
    const manager = profile({ role: "manager" });

    expect(hasPermission(manager, "statistics", "read")).toBe(true);
    expect(canManageUsers(manager)).toBe(true);
  });

  it("does not allow default staff to read statistics", () => {
    const staff = profile({ role: "staff", permissions: {} });

    expect(hasPermission(staff, "statistics", "read")).toBe(false);
  });

  it("allows custom staff actions only", () => {
    const staff = profile({
      role: "staff",
      permissions: { orders: ["read"] },
    });

    expect(hasPermission(staff, "orders", "read")).toBe(true);
    expect(hasPermission(staff, "orders", "create")).toBe(false);
  });
});
