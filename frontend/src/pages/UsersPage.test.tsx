import { describe, expect, it, vi } from "vitest";

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => ({ profile: null }),
}));

vi.mock("../services/userService", () => ({
  userService: {},
}));

import { DEFAULT_USER_FORM, BUSINESS_PERMISSION_OPTIONS, PERMISSION_GROUPS, canSelectRole } from "./UsersPage";
import { DEFAULT_STAFF_PERMISSIONS } from "../shared/auth/permissions";

describe("canSelectRole", () => {
  it("does not allow anyone to select admin", () => {
    expect(canSelectRole("admin", "admin")).toBe(false);
    expect(canSelectRole("manager", "admin")).toBe(false);
    expect(canSelectRole("staff", "admin")).toBe(false);
  });

  it("allows admin and manager to select manager or staff", () => {
    expect(canSelectRole("admin", "manager")).toBe(true);
    expect(canSelectRole("admin", "staff")).toBe(true);
    expect(canSelectRole("manager", "manager")).toBe(true);
    expect(canSelectRole("manager", "staff")).toBe(true);
  });

  it("does not allow staff to select roles", () => {
    expect(canSelectRole("staff", "manager")).toBe(false);
    expect(canSelectRole("staff", "staff")).toBe(false);
  });
});

describe("BUSINESS_PERMISSION_OPTIONS", () => {
  it("matches backend-supported business actions exactly", () => {
    expect(BUSINESS_PERMISSION_OPTIONS.map(({ module, action }) => `${module}:${action}`)).toEqual([
      "catalog:read",
      "catalog:create",
      "catalog:update",
      "catalog:delete",
      "inventory:read",
      "inventory:import",
      "inventory:export",
      "inventory:delete",
      "orders:read",
      "orders:create",
      "orders:update",
      "orders:delete",
      "orders:update_status",
      "orders:restore_stock",
      "shipping:read",
      "shipping:create",
      "shipping:update",
      "shipping:delete",
      "sales:read",
      "sales:create",
      "sales:update",
      "sales:delete",
      "statistics:read",
    ]);
    expect(BUSINESS_PERMISSION_OPTIONS).not.toContainEqual(
      expect.objectContaining({ module: "statistics", action: "export" }),
    );
  });

  it("uses Thêm mới labels for create permissions", () => {
    expect(BUSINESS_PERMISSION_OPTIONS.filter((option) => option.action === "create").map((option) => option.label)).toEqual([
      "Thêm mới sản phẩm",
      "Thêm mới đơn hàng",
      "Thêm mới đơn vị giao hàng",
      "Thêm mới giao dịch bán hàng",
    ]);
    expect(BUSINESS_PERMISSION_OPTIONS.some((option) => option.label.startsWith("Tạo"))).toBe(false);
  });
});

describe("PERMISSION_GROUPS", () => {
  it("groups CRUD permissions by business module for easier scanning", () => {
    expect(PERMISSION_GROUPS.map((group) => group.module)).toEqual([
      "catalog",
      "inventory",
      "orders",
      "shipping",
      "sales",
      "statistics",
    ]);
    expect(PERMISSION_GROUPS.find((group) => group.module === "catalog")?.options.map((option) => option.action)).toEqual([
      "read",
      "create",
      "update",
      "delete",
    ]);
  });
});

describe("DEFAULT_USER_FORM", () => {
  it("starts staff creation with materialized default permissions", () => {
    expect(DEFAULT_USER_FORM.role).toBe("staff");
    expect(DEFAULT_USER_FORM.permissions).toEqual(DEFAULT_STAFF_PERMISSIONS);
  });
});
