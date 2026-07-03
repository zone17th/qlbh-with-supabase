import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

const authMocks = vi.hoisted(() => ({
  logout: vi.fn(),
  profile: {
    id: "user-1",
    email: "admin@example.com",
    role: "admin",
    full_name: "Admin User",
    date_of_birth: null,
    permissions: {},
  },
  user: { email: "admin@example.com" },
}));

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => authMocks,
}));

vi.mock("../pages/DashboardPage", () => ({ DashboardPage: () => null }));
vi.mock("../pages/CatalogPage", () => ({ CatalogPage: () => null }));
vi.mock("../pages/InventoryPage", () => ({ InventoryPage: () => null }));
vi.mock("../pages/OrdersPage", () => ({ OrdersPage: () => null }));
vi.mock("../pages/ShippingProvidersPage", () => ({ ShippingProvidersPage: () => null }));
vi.mock("../pages/UsersPage", () => ({ UsersPage: () => null }));

import { AppLayout } from "./AppLayout";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AppLayout", () => {
  it("renders Vietnamese header navigation without a sidebar", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppLayout activePath="/dashboard">
          <div>Page content</div>
        </AppLayout>
      </MemoryRouter>,
    );

    expect(screen.getByRole("banner")).toHaveTextContent("MiniSello");
    expect(screen.getByRole("navigation", { name: "Điều hướng chính" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tổng quan/ })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: /Sản phẩm/ })).toHaveAttribute("href", "/sales");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hồ sơ cá nhân" })).toBeInTheDocument();
  });

  it("opens Vietnamese navigation links from the mobile menu", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppLayout activePath="/dashboard">
          <div>Page content</div>
        </AppLayout>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Mở menu điều hướng" }));

    expect(screen.getByRole("navigation", { name: "Điều hướng di động" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Đơn vị giao hàng/ }).at(-1)).toHaveAttribute(
      "href",
      "/shipping-providers",
    );
  });

  it("keeps compact navigation below the xl breakpoint", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppLayout activePath="/dashboard">
          <div>Page content</div>
        </AppLayout>
      </MemoryRouter>,
    );

    expect(screen.getByRole("navigation", { name: "Điều hướng chính" })).toHaveClass("hidden", "xl:flex");
    expect(screen.getByRole("button", { name: "Mở menu điều hướng" })).toHaveClass("xl:hidden");
  });
});
