import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({
  value: {
    isLoading: false,
    profile: null,
    refreshProfile: vi.fn(),
    user: null,
  },
}));

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => authState.value,
}));

vi.mock("../pages/ChangePasswordPage", () => ({
  ChangePasswordPage: () => <div>change password page</div>,
}));

vi.mock("../pages/LoginPage", () => ({
  LoginPage: () => <div>login page</div>,
}));

vi.mock("../pages/DashboardPage", () => ({ DashboardPage: () => <div /> }));
vi.mock("../pages/CatalogPage", () => ({ CatalogPage: () => <div /> }));
vi.mock("../pages/InventoryPage", () => ({ InventoryPage: () => <div /> }));
vi.mock("../pages/OrdersPage", () => ({ OrdersPage: () => <div /> }));
vi.mock("../pages/ShippingProvidersPage", () => ({ ShippingProvidersPage: () => <div /> }));
vi.mock("../pages/ProfilePage", () => ({ ProfilePage: () => <div /> }));
vi.mock("../pages/UsersPage", () => ({ UsersPage: () => <div /> }));

import { AppRoutes } from "./routes";

afterEach(() => cleanup());

describe("AppRoutes", () => {
  it("allows one-time password setup links without a logged-in session", () => {
    render(
      <MemoryRouter initialEntries={["/change-password?token=setup-token"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(screen.getByText("change password page")).toBeInTheDocument();
  });

  it("keeps the session change-password route behind login when token is missing", () => {
    render(
      <MemoryRouter initialEntries={["/change-password"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(screen.getByText("login page")).toBeInTheDocument();
  });
});
