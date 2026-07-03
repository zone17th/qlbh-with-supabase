import { describe, expect, it } from "vitest";

import { canManageUsers, DEFAULT_STAFF_PERMISSIONS, hasPermission, type UserProfile } from "./permissions";

function profile(overrides: Partial<UserProfile>): UserProfile {
  return {
    id: "user-1",
    email: "user@example.com",
    role: "staff",
    full_name: null,
    date_of_birth: null,
    must_change_password: false,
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

  it("does not allow empty staff permissions", () => {
    const staff = profile({ role: "staff", permissions: {} });

    expect(hasPermission(staff, "catalog", "read")).toBe(false);
    expect(hasPermission(staff, "orders", "create")).toBe(false);
  });

  it("allows materialized default staff grants", () => {
    const staff = profile({ role: "staff", permissions: DEFAULT_STAFF_PERMISSIONS });

    expect(hasPermission(staff, "catalog", "read")).toBe(true);
    expect(hasPermission(staff, "orders", "read")).toBe(true);
    expect(hasPermission(staff, "orders", "create")).toBe(true);
    expect(hasPermission(staff, "orders", "update")).toBe(true);
    expect(hasPermission(staff, "orders", "update_status")).toBe(true);
    expect(hasPermission(staff, "inventory", "read")).toBe(true);
    expect(hasPermission(staff, "shipping", "read")).toBe(true);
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
