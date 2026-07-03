import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const catalogMocks = vi.hoisted(() => ({
  categories: vi.fn(),
  createCategory: vi.fn(),
  createProduct: vi.fn(),
  deleteCategory: vi.fn(),
  deleteProduct: vi.fn(),
  products: vi.fn(),
  updateCategory: vi.fn(),
  updateProduct: vi.fn(),
}));

vi.mock("../services/catalogService", () => ({
  catalogService: catalogMocks,
}));

import { CatalogPage } from "./CatalogPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CatalogPage", () => {
  function mockCatalogData() {
    catalogMocks.categories.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  }

  it("keeps product form actions compact on mobile", () => {
    mockCatalogData();

    render(<CatalogPage />);

    const submitButton = screen.getByRole("button", { name: "Thêm sản phẩm" });
    const resetButton = screen.getByRole("button", { name: "Làm mới biểu mẫu sản phẩm" });
    const addVariantButton = screen.getByRole("button", { name: "Thêm phân loại" });
    const searchButton = screen.getByRole("button", { name: "Tìm kiếm sản phẩm" });

    expect(within(addVariantButton).getByText("Thêm phân loại")).toHaveClass("hidden", "sm:inline");
    expect(submitButton).toHaveClass("whitespace-nowrap");
    expect(resetButton).toHaveClass("w-12");
    expect(searchButton).toHaveClass("whitespace-nowrap");
    expect(within(resetButton).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");
  });
});
