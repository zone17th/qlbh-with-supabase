import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  function mockInventoryPageData() {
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
  }

  it("uses paginated inventory summary results", async () => {
    mockInventoryPageData();

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    await waitFor(() => expect(inventoryMocks.summary).toHaveBeenCalledWith(expect.objectContaining({ page: 0, size: 20 })));
    expect(screen.getByText("Trang 1 / 2")).toBeInTheDocument();
  });

  it("reloads inventory summary with a custom page size", async () => {
    const user = userEvent.setup();
    mockInventoryPageData();

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    await user.selectOptions(screen.getByRole("combobox", { name: "Số dòng mỗi trang" }), "50");

    await waitFor(() => expect(inventoryMocks.summary).toHaveBeenCalledWith(expect.objectContaining({ page: 0, size: 50 })));
  });

  it("shows inventory summary and transaction history as separate tabs", async () => {
    const user = userEvent.setup();
    mockInventoryPageData();

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    expect(screen.getByRole("tab", { name: "Tổng hợp tồn kho" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("heading", { name: "Lịch sử giao dịch kho" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));

    expect(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("heading", { name: "Tổng hợp tồn kho" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Lịch sử giao dịch kho" })).toBeInTheDocument();
  });

  it("places inventory data tabs inside the data card header", async () => {
    mockInventoryPageData();

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    const dataCard = screen.getByTestId("inventory-data-card");

    expect(within(dataCard).getByRole("tab", { name: "Tổng hợp tồn kho" })).toBeInTheDocument();
    expect(within(dataCard).getByRole("button", { name: "Tìm kiếm tồn kho" })).toBeInTheDocument();
  });

  it("opens the inventory modal directly and updates the title from its tabs", async () => {
    const user = userEvent.setup();
    mockInventoryPageData();

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    expect(screen.queryByRole("button", { name: "Làm mới biểu mẫu nhập kho" })).not.toBeInTheDocument();

    const createButton = screen.getByRole("button", { name: "Tạo giao dịch kho" });
    const mobileCreateButton = screen.getByRole("button", { name: "Tạo giao dịch kho trên mobile" });

    expect(createButton).toHaveClass("sm:w-56");
    expect(mobileCreateButton).toHaveClass("bottom-28", "mobile-create-fab", "sm:hidden");
    expect(within(mobileCreateButton).getByText("Nhập/xuất kho")).toHaveClass("mobile-create-fab__label");

    await user.click(createButton);

    let dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Nhập kho" })).toBeInTheDocument();
    expect(within(dialog).getByText("Đơn giá nhập")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Làm mới biểu mẫu nhập kho" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("tab", { name: "Xuất kho" }));

    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Xuất kho" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Làm mới biểu mẫu xuất kho" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Đóng" }));
    await user.click(screen.getByRole("button", { name: "Tạo giao dịch kho trên mobile" }));

    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Xuất kho" })).toBeInTheDocument();
  });

  it("uses compact mobile action buttons for modal forms and filters", async () => {
    const user = userEvent.setup();
    mockInventoryPageData();

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    await user.click(screen.getByRole("button", { name: "Tạo giao dịch kho" }));

    const importReset = screen.getByRole("button", { name: "Làm mới biểu mẫu nhập kho" });
    const addImportVariant = screen.getByRole("button", { name: "Thêm phân loại nhập kho" });
    const summarySearch = screen.getByRole("button", { name: "Tìm kiếm tồn kho" });
    const summaryReset = screen.getByRole("button", { name: "Làm mới bộ lọc tồn kho" });

    expect(importReset).toHaveClass("w-12");
    expect(within(importReset).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");
    expect(within(addImportVariant).getByText("Thêm phân loại")).toHaveClass("hidden", "sm:inline");
    expect(summarySearch).toHaveClass("whitespace-nowrap");
    expect(summaryReset).toHaveClass("w-12");
  });
});
