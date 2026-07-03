import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const catalogMocks = vi.hoisted(() => ({
  products: vi.fn(),
}));

const inventoryMocks = vi.hoisted(() => ({
  importOptions: vi.fn(),
}));

const orderMocks = vi.hoisted(() => ({
  create: vi.fn(),
  delete: vi.fn(),
  list: vi.fn(),
  restoreStock: vi.fn(),
  update: vi.fn(),
  updateStatus: vi.fn(),
}));

const shippingMocks = vi.hoisted(() => ({
  list: vi.fn(),
}));

vi.mock("../services/catalogService", () => ({
  catalogService: catalogMocks,
}));

vi.mock("../services/inventoryService", () => ({
  inventoryService: inventoryMocks,
}));

vi.mock("../services/orderService", () => ({
  orderService: orderMocks,
}));

vi.mock("../services/shippingService", () => ({
  shippingService: shippingMocks,
}));

import { OrdersPage } from "./OrdersPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("OrdersPage", () => {
  function mockOrdersPageData() {
    orderMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 5000, totalElements: 0, totalPages: 0 });
    shippingMocks.list.mockResolvedValue({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });
  }

  it("uses compact mobile action buttons in filters", () => {
    mockOrdersPageData();

    render(<OrdersPage />);

    const searchButton = screen.getByRole("button", { name: "Tìm kiếm đơn hàng" });
    const resetButton = screen.getByRole("button", { name: "Làm mới bộ lọc đơn hàng" });

    expect(searchButton).toHaveClass("whitespace-nowrap");
    expect(resetButton).toHaveClass("w-12");
    expect(within(resetButton).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");
  });
});
