import { cleanup, render, screen, within } from "@testing-library/react";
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
    must_change_password: false,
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
    const desktopNav = screen.getByRole("navigation", { name: "Điều hướng chính" });
    expect(desktopNav).toBeInTheDocument();
    expect(within(desktopNav).getByRole("link", { name: /Tổng quan/ })).toHaveAttribute("href", "/dashboard");
    expect(within(desktopNav).getByRole("link", { name: /Sản phẩm/ })).toHaveAttribute("href", "/sales");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hồ sơ cá nhân" })).toBeInTheDocument();
  });

  it("renders a fixed bottom navigation for mobile", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppLayout activePath="/dashboard">
          <div>Page content</div>
        </AppLayout>
      </MemoryRouter>,
    );

    const mobileNav = screen.getByRole("navigation", { name: "Điều hướng di động" });
    expect(mobileNav).toHaveClass("fixed", "bottom-0", "xl:hidden");
    expect(screen.getByText("Page content").parentElement).toHaveClass("pb-[calc(184px+env(safe-area-inset-bottom))]");
    expect(screen.getAllByRole("link", { name: /Đơn vị giao hàng/ }).at(-1)).toHaveAttribute(
      "href",
      "/shipping-providers",
    );
    expect(screen.queryByRole("button", { name: "Mở menu điều hướng" })).not.toBeInTheDocument();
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
    expect(screen.getByRole("navigation", { name: "Điều hướng di động" })).toHaveClass("xl:hidden");
  });
});
