import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const catalogMocks = vi.hoisted(() => ({
  products: vi.fn(),
}));

const inventoryMocks = vi.hoisted(() => ({
  deleteTransaction: vi.fn(),
  exportStock: vi.fn(),
  importOptions: vi.fn(),
  importStock: vi.fn(),
  summary: vi.fn(),
  transactions: vi.fn(),
}));

vi.mock("../services/catalogService", () => ({
  catalogService: catalogMocks,
}));

vi.mock("../services/inventoryService", () => ({
  inventoryService: inventoryMocks,
}));

import { InventoryPage } from "./InventoryPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("InventoryPage", () => {
  it("uses paginated inventory summary results", async () => {
    catalogMocks.products.mockResolvedValue({
      items: [{ id: 1, name: "Áo thun", categoryId: 1, warrantyMonths: 1, variants: [{ variantName: "Đen" }] }],
      page: 0,
      size: 500,
      totalElements: 1,
      totalPages: 1,
    });
    inventoryMocks.summary.mockResolvedValue({
      items: [{
        productId: 1,
        productName: "Áo thun",
        variantName: "Đen",
        totalImported: 10,
        totalExported: 2,
        currentStock: 8,
        averageImportPrice: 100000,
        pendingOrderQuantity: 1,
        shippedOrderQuantity: 2,
        availableAfterPending: 7,
      }],
      page: 0,
      size: 20,
      totalElements: 21,
      totalPages: 2,
    });
    inventoryMocks.transactions.mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    await waitFor(() => expect(inventoryMocks.summary).toHaveBeenCalledWith(expect.objectContaining({ page: 0, size: 20 })));
    expect(screen.getByText("Trang 1 / 2")).toBeInTheDocument();
  });
});
