import { describe, expect, it, vi } from "vitest";

vi.mock("../pages/DashboardPage", () => ({ DashboardPage: () => null }));
vi.mock("../pages/CatalogPage", () => ({ CatalogPage: () => null }));
vi.mock("../pages/InventoryPage", () => ({ InventoryPage: () => null }));
vi.mock("../pages/OrdersPage", () => ({ OrdersPage: () => null }));
vi.mock("../pages/ShippingProvidersPage", () => ({ ShippingProvidersPage: () => null }));
vi.mock("../pages/UsersPage", () => ({ UsersPage: () => null }));

import { DEFAULT_STAFF_PERMISSIONS, type UserProfile } from "../shared/auth/permissions";
import { canAccessPath, getAllowedPath, getFirstAllowedPath, getVisibleRoutes } from "./routes";

function profile(role: UserProfile["role"], permissions: UserProfile["permissions"] = {}): UserProfile {
  return {
    id: `${role}-1`,
    email: `${role}@example.com`,
    role,
    full_name: null,
    date_of_birth: null,
    must_change_password: false,
    permissions,
  };
}

describe("route permissions", () => {
  it("routes default staff to the first readable business page", () => {
    const staff = profile("staff", DEFAULT_STAFF_PERMISSIONS);

    expect(getFirstAllowedPath(staff)).toBe("/sales");
    expect(getVisibleRoutes(staff).map((route) => route.path)).not.toContain("/dashboard");
    expect(getVisibleRoutes(staff).map((route) => route.path)).not.toContain("/users");
  });

  it("checks direct path access and falls back when a path is blocked", () => {
    const staff = profile("staff", DEFAULT_STAFF_PERMISSIONS);

    expect(canAccessPath(staff, "/dashboard")).toBe(false);
    expect(canAccessPath(staff, "/users")).toBe(false);
    expect(canAccessPath(staff, "/sales")).toBe(true);
    expect(canAccessPath(staff, "/profile")).toBe(true);
    expect(getAllowedPath(staff, "/dashboard")).toBe("/sales");
    expect(getAllowedPath(staff, "/orders")).toBe("/orders");
  });

  it("routes admin and manager to dashboard first", () => {
    expect(getFirstAllowedPath(profile("admin"))).toBe("/dashboard");
    expect(getFirstAllowedPath(profile("manager"))).toBe("/dashboard");
  });

  it("forces users with temporary passwords to the password change page", () => {
    const staff = { ...profile("staff", DEFAULT_STAFF_PERMISSIONS), must_change_password: true };

    expect(getFirstAllowedPath(staff)).toBe("/change-password");
    expect(canAccessPath(staff, "/sales")).toBe(false);
    expect(canAccessPath(staff, "/change-password")).toBe(true);
    expect(getAllowedPath(staff, "/sales")).toBe("/change-password");
  });
});
