import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const serviceMocks = vi.hoisted(() => ({
  create: vi.fn(),
  delete: vi.fn(),
  list: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../services/shippingService", () => ({
  shippingService: serviceMocks,
}));

import { ShippingProvidersPage } from "./ShippingProvidersPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ShippingProvidersPage", () => {
  it("places create action above the search card like the orders page", () => {
    serviceMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    render(<ShippingProvidersPage />);

    const createButton = screen.getByRole("button", { name: /Tạo đơn vị/ });
    const searchInput = screen.getByPlaceholderText("Tên đơn vị...");

    expect(createButton.compareDocumentPosition(searchInput)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole("button", { name: /Làm mới/ })).toBeInTheDocument();
  });

  it("opens the create form in a modal instead of rendering it inline", async () => {
    const user = userEvent.setup();
    serviceMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    render(<ShippingProvidersPage />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Tạo đơn vị giao hàng mới/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Tạo đơn vị/ }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Tạo đơn vị giao hàng mới/ })).toBeInTheDocument();
  });

  it("uses compact mobile action buttons in filters and form", async () => {
    const user = userEvent.setup();
    serviceMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    render(<ShippingProvidersPage />);

    const searchButton = screen.getByRole("button", { name: "Tìm kiếm đơn vị giao hàng" });
    const filterReset = screen.getByRole("button", { name: "Làm mới bộ lọc đơn vị giao hàng" });

    expect(searchButton).toHaveClass("whitespace-nowrap");
    expect(filterReset).toHaveClass("w-12");
    expect(within(filterReset).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");

    await user.click(screen.getByRole("button", { name: /Tạo đơn vị/ }));

    const formReset = screen.getByRole("button", { name: "Làm mới biểu mẫu đơn vị giao hàng" });
    expect(formReset).toHaveClass("w-12");
    expect(within(formReset).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");
  });
});
