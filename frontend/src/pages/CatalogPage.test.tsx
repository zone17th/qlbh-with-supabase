import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("filters products by multiple categories and clears the selection", async () => {
    const user = userEvent.setup();
    catalogMocks.categories.mockResolvedValue({
      items: [
        { id: 1, name: "Thời trang", description: "" },
        { id: 2, name: "Phụ kiện", description: "" },
      ],
      page: 0,
      size: 500,
      totalElements: 2,
      totalPages: 1,
    });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    render(<CatalogPage />);

    await user.click(await screen.findByRole("combobox", { name: "Danh mục" }));
    await user.click(screen.getByRole("option", { name: "Thời trang" }));
    await user.click(screen.getByRole("option", { name: "Phụ kiện" }));
    await user.click(screen.getByRole("button", { name: "Tìm kiếm sản phẩm" }));

    await waitFor(() => {
      expect(catalogMocks.products).toHaveBeenLastCalledWith(expect.objectContaining({ categoryIds: "1,2" }));
    });

    await user.click(screen.getByRole("button", { name: "Làm mới bộ lọc sản phẩm" }));
    expect(screen.getByRole("combobox", { name: "Danh mục" })).toHaveTextContent("Tất cả danh mục");
    await waitFor(() => {
      expect(catalogMocks.products).toHaveBeenLastCalledWith(expect.objectContaining({ categoryIds: undefined }));
    });
  });

  it("keeps product form inside a modal with compact mobile actions", async () => {
    const user = userEvent.setup();
    mockCatalogData();

    render(<CatalogPage />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Thêm sản phẩm mới" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Thêm mới sản phẩm/danh mục" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Thêm sản phẩm mới" })).toBeInTheDocument();

    const submitButton = within(dialog).getByRole("button", { name: "Thêm sản phẩm" });
    const resetButton = within(dialog).getByRole("button", { name: "Làm mới biểu mẫu sản phẩm" });
    const addVariantButton = within(dialog).getByRole("button", { name: "Thêm phân loại" });
    const searchButton = screen.getByRole("button", { name: "Tìm kiếm sản phẩm" });

    expect(within(addVariantButton).getByText("Thêm phân loại")).toHaveClass("hidden", "sm:inline");
    expect(submitButton).toHaveClass("whitespace-nowrap");
    expect(resetButton).toHaveClass("w-12");
    expect(searchButton).toHaveClass("whitespace-nowrap");
    expect(within(resetButton).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");
  });

  it("keeps category form inside a modal", async () => {
    const user = userEvent.setup();
    mockCatalogData();

    render(<CatalogPage />);

    await user.click(screen.getByRole("tab", { name: "Danh mục" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Thêm danh mục mới" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Thêm mới sản phẩm/danh mục" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Thêm danh mục mới" })).toBeInTheDocument();
  });

  it("places the add action in the page header and lets the modal switch type", async () => {
    const user = userEvent.setup();
    mockCatalogData();

    render(<CatalogPage />);

    const createButton = screen.getByRole("button", { name: "Thêm mới sản phẩm/danh mục" });
    const mobileCreateButton = screen.getByRole("button", { name: "Thêm mới sản phẩm/danh mục trên mobile" });
    const catalogCard = screen.getByRole("tab", { name: "Sản phẩm" }).closest(".bg-white");

    expect(createButton).toHaveClass("sm:w-56");
    expect(mobileCreateButton).toHaveClass("bottom-28", "mobile-create-fab", "sm:hidden");
    expect(within(mobileCreateButton).getByText("Sản phẩm/danh mục")).toHaveClass("mobile-create-fab__label");
    expect(catalogCard).toBeTruthy();
    expect(catalogCard?.contains(createButton)).toBe(false);

    await user.click(createButton);

    let dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Thêm sản phẩm mới" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("tab", { name: "Danh mục" }));

    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Thêm danh mục mới" })).toBeInTheDocument();
  });

  it("uses the shared page navigation on the product tab", async () => {
    catalogMocks.categories.mockResolvedValue({ items: [], page: 0, size: 500, totalElements: 0, totalPages: 0 });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 53, totalPages: 3 });

    render(<CatalogPage />);

    expect(await screen.findByText("Hiển thị 1-20 / 53")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Số dòng mỗi trang" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Số trang" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang đầu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang cuối" })).toBeInTheDocument();
  });

  it("uses the shared page navigation on the category tab", async () => {
    const user = userEvent.setup();
    catalogMocks.categories.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 37, totalPages: 2 });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    render(<CatalogPage />);

    await user.click(screen.getByRole("tab", { name: "Danh mục" }));

    expect(await screen.findByText("Hiển thị 1-20 / 37")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Số dòng mỗi trang" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Số trang" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang đầu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang cuối" })).toBeInTheDocument();
  });
});
