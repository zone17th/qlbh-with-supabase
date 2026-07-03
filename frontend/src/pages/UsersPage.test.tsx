import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const userServiceMocks = vi.hoisted(() => ({
  create: vi.fn(),
  list: vi.fn(),
  resetPassword: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => ({ profile: { id: "admin-1", email: "admin@example.com", role: "admin" } }),
}));

vi.mock("../services/userService", () => ({
  userService: userServiceMocks,
}));

import { DEFAULT_USER_FORM, BUSINESS_PERMISSION_OPTIONS, PERMISSION_GROUPS, UsersPage, canSelectRole } from "./UsersPage";
import { DEFAULT_STAFF_PERMISSIONS } from "../shared/auth/permissions";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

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

describe("UsersPage", () => {
  it("keeps create, permission edit, and reset password forms inside action modals", async () => {
    const user = userEvent.setup();
    userServiceMocks.list.mockResolvedValue([
      {
        id: "staff-1",
        email: "staff@example.com",
        full_name: "Nhân viên kho",
        role: "staff",
        permissions: DEFAULT_STAFF_PERMISSIONS,
      },
    ]);

    render(<UsersPage />);

    expect(await screen.findAllByText("staff@example.com")).not.toHaveLength(0);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Chỉnh sửa người dùng" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Reset mật khẩu" })).not.toBeInTheDocument();

    const createButton = screen.getByRole("button", { name: "Thêm mới người dùng" });
    const mobileCreateButton = screen.getByRole("button", { name: "Thêm mới người dùng trên mobile" });

    expect(createButton).toHaveClass("hidden", "sm:inline-flex", "sm:w-56");
    expect(mobileCreateButton).toHaveClass("bottom-28", "mobile-create-fab", "sm:hidden");
    expect(within(mobileCreateButton).getByText("Thêm người dùng")).toHaveClass("mobile-create-fab__label");

    await user.click(mobileCreateButton);
    let dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Thêm mới người dùng" })).toBeInTheDocument();
    expect(dialog.parentElement).toHaveClass("z-[70]", "py-4", "sm:py-6");
    expect(dialog.parentElement).not.toHaveClass("pb-[calc(104px+env(safe-area-inset-bottom))]");

    await user.click(within(dialog).getByRole("button", { name: "Đóng" }));
    await user.click(screen.getAllByRole("button", { name: "Chỉnh sửa người dùng" })[0]);
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Chỉnh sửa người dùng" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Đóng" }));
    await user.click(screen.getAllByRole("button", { name: "Reset mật khẩu" })[0]);
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Reset mật khẩu" })).toBeInTheDocument();
  });
});
