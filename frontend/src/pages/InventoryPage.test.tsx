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
  updateTransaction: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  profile: {
    id: "admin-1",
    email: "admin@example.com",
    role: "admin",
    permissions: {},
  },
}));

vi.mock("../services/catalogService", () => ({
  catalogService: catalogMocks,
}));

vi.mock("../services/inventoryService", () => ({
  inventoryService: inventoryMocks,
}));

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => authState,
}));

import { InventoryPage } from "./InventoryPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("InventoryPage", () => {
  function mockInventoryPageData({
    transactions = [],
  }: {
    transactions?: unknown[];
  } = {}) {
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
      items: transactions,
      page: 0,
      size: 20,
      totalElements: transactions.length,
      totalPages: transactions.length ? 1 : 0,
    });
  }

  function manualImportTransaction(overrides: Record<string, unknown> = {}) {
    return {
      id: 11,
      productId: 1,
      productName: "Áo thun",
      variantName: "Đen",
      importPrice: 100000,
      quantity: 10,
      type: "IMPORT",
      source: "MANUAL",
      sourceId: null,
      batchCode: "IMP-TEST",
      invoiceFile: "old.pdf",
      importTransactionId: null,
      transactionDate: "2026-07-01",
      note: "old note",
      ...overrides,
    };
  }

  it("filters summary and transaction history by multiple products", async () => {
    const user = userEvent.setup();
    mockInventoryPageData();
    catalogMocks.products.mockResolvedValue({
      items: [
        { id: 1, name: "Áo thun", categoryId: 1, warrantyMonths: 1, variants: [{ variantName: "Đen" }] },
        { id: 2, name: "Quần jeans", categoryId: 1, warrantyMonths: 1, variants: [{ variantName: "Xanh" }] },
      ],
      page: 0,
      size: 500,
      totalElements: 2,
      totalPages: 1,
    });

    render(<InventoryPage />);

    await waitFor(() => expect(catalogMocks.products).toHaveBeenCalled());
    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    await user.click(await screen.findByRole("option", { name: "Áo thun" }));
    await user.click(screen.getByRole("option", { name: "Quần jeans" }));
    await user.click(screen.getByRole("button", { name: "Tìm kiếm tồn kho" }));

    await waitFor(() => {
      expect(inventoryMocks.summary).toHaveBeenLastCalledWith(expect.objectContaining({ productIds: "1,2" }));
    });

    await user.click(screen.getByRole("button", { name: "Làm mới bộ lọc tồn kho" }));
    expect(screen.getByRole("combobox", { name: "Sản phẩm" })).toHaveTextContent("Tất cả sản phẩm");

    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));
    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    await user.click(screen.getByRole("option", { name: "Áo thun" }));
    await user.click(screen.getByRole("option", { name: "Quần jeans" }));
    await user.click(screen.getByRole("button", { name: "Tìm kiếm giao dịch kho" }));

    await waitFor(() => {
      expect(inventoryMocks.transactions).toHaveBeenLastCalledWith(expect.objectContaining({ productIds: "1,2" }));
    });

    await user.click(screen.getByRole("button", { name: "Làm mới bộ lọc giao dịch kho" }));
    expect(screen.getByRole("combobox", { name: "Sản phẩm" })).toHaveTextContent("Tất cả sản phẩm");
  });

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

  it("aligns summary mobile variants and values for compact cards", async () => {
    mockInventoryPageData();

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");

    const mobileCard = screen.getByTestId("inventory-summary-mobile-card-1");
    expect(within(mobileCard).getByText("Đen").parentElement).toHaveClass("flex", "items-baseline");
    const availableLabel = within(mobileCard).getByText("Khả dụng");
    expect(availableLabel).toHaveClass("leading-5");
    expect(availableLabel.parentElement).toHaveClass("flex", "items-baseline");
    expect(availableLabel.parentElement?.lastElementChild).toHaveClass("leading-5");
    for (const label of ["Đơn giá nhập TB", "Tồn hiện tại", "Tổng nhập", "Tổng xuất", "Chờ giao", "Đã giao"]) {
      const labelElement = within(mobileCard).getByText(label);
      expect(labelElement).toHaveClass("leading-5");
      expect(labelElement.parentElement).toHaveClass("flex", "items-baseline");
      expect(labelElement.parentElement?.lastElementChild).toHaveClass("leading-5");
    }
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

  it("combines transaction identity metadata and type beside the product name", async () => {
    const user = userEvent.setup();
    mockInventoryPageData({ transactions: [manualImportTransaction({ id: 410, transactionDate: "2026-07-27" })] });

    render(<InventoryPage />);

    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));

    const table = screen.getByRole("table");
    const row = within(table).getAllByRole("row")[1];
    const productCell = within(row).getAllByRole("cell")[0];
    const variantCell = within(row).getAllByRole("cell")[1];
    const headers = within(table).getAllByRole("columnheader").map((header) => header.textContent?.trim());

    expect(headers).toEqual(["Sản phẩm", "Phân loại", "Nguồn", "Đơn giá nhập", "Số lượng", "Ghi chú", "Thao tác"]);
    expect(productCell).toHaveTextContent("Áo thun");
    expect(productCell).toHaveTextContent("#410 · 27-07-2026");
    const metadata = within(productCell).getByText("#410 · 27-07-2026");
    expect(metadata.parentElement?.textContent).toContain("Nhập");
    expect(within(variantCell).getByText("Đen")).toHaveClass("inline-flex", "rounded", "text-sm");

    const mobileIdentity = within(screen.getByTestId("inventory-transactions-mobile")).getByText("#410 · 27-07-2026");
    expect(mobileIdentity.parentElement?.textContent).toContain("Nhập");
    expect(mobileIdentity.parentElement).toHaveClass("items-baseline");
    const mobileHeader = screen.getByTestId("inventory-transaction-mobile-header-410");
    expect(within(mobileHeader).getByText("Áo thun")).toBeInTheDocument();
    expect(within(mobileHeader).getByText("Đen").parentElement).toHaveClass("flex", "items-baseline");
    expect(within(mobileHeader).getByText("Thủ công")).toHaveClass("text-sm");
    expect(within(mobileHeader).getByRole("button", { name: "Xóa giao dịch kho" })).toBeInTheDocument();

    const mobileList = screen.getByTestId("inventory-transactions-mobile");
    for (const label of ["Số lượng", "Đơn giá nhập"]) {
      const labelElement = within(mobileList).getByText(label);
      expect(labelElement).toHaveClass("leading-5");
      expect(labelElement.parentElement).toHaveClass("flex", "items-baseline");
      expect(labelElement.parentElement?.lastElementChild).toHaveClass("leading-5");
    }
    expect(within(mobileList).queryByText("File hóa đơn")).not.toBeInTheDocument();
    expect(within(mobileList).getByText("Đơn giá nhập").parentElement?.lastElementChild).toHaveClass("break-words");
  });

  it("separates transaction filters from the result list", async () => {
    const user = userEvent.setup();
    mockInventoryPageData();

    render(<InventoryPage />);

    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));

    expect(screen.getByTestId("inventory-transaction-filters")).toHaveClass("mb-4");
  });

  it("renders the transaction source as a badge in its own column", async () => {
    const user = userEvent.setup();
    mockInventoryPageData({ transactions: [manualImportTransaction({ source: "MANUAL" })] });

    render(<InventoryPage />);

    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));

    const row = within(screen.getByRole("table")).getAllByRole("row")[1];
    const sourceCell = within(row).getAllByRole("cell")[2];
    expect(within(sourceCell).getByText("Thủ công")).toHaveClass("inline-flex", "rounded-md", "text-sm");
  });

  it("caps the transaction date range width on wide screens", async () => {
    const user = userEvent.setup();
    mockInventoryPageData();

    render(<InventoryPage />);

    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));

    const dateRange = screen.getByRole("group", { name: "Ngày giao dịch" });
    expect(dateRange).toHaveClass("xl:w-[420px]", "xl:flex-none");
    expect(dateRange).not.toHaveClass("flex-[2]");
  });

  it("anchors transaction actions to the row edge without an empty edit slot", async () => {
    const user = userEvent.setup();
    mockInventoryPageData({
      transactions: [
        manualImportTransaction({ id: 11 }),
        manualImportTransaction({ id: 12, type: "EXPORT", source: "ORDER" }),
      ],
    });

    render(<InventoryPage />);

    await waitFor(() => expect(inventoryMocks.transactions).toHaveBeenCalled());
    const tabs = screen.getAllByRole("tab");
    await user.click(tabs[1]);

    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    const manualRow = rows.find((row) => row.textContent?.includes("11"));
    const orderRow = rows.find((row) => row.textContent?.includes("12"));
    if (!manualRow || !orderRow) throw new Error("Transaction rows not found");

    const manualActions = within(manualRow).getAllByRole("cell").at(-1);
    const orderActions = within(orderRow).getAllByRole("cell").at(-1);
    if (!manualActions || !orderActions) throw new Error("Transaction action cells not found");

    const manualActionGroup = manualActions.querySelector("div");
    const orderActionGroup = orderActions.querySelector("div");
    expect(manualActionGroup).toHaveClass("min-w-[72px]", "justify-end");
    expect(orderActionGroup).toHaveClass("min-w-[72px]", "justify-end");
    expect(within(manualActions).getAllByRole("button")).toHaveLength(2);
    expect(within(orderActions).getAllByRole("button")).toHaveLength(1);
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

  it("edits manual import transactions with product and variant locked", async () => {
    const user = userEvent.setup();
    const tx = manualImportTransaction();
    mockInventoryPageData({
      transactions: [
        tx,
        manualImportTransaction({ id: 12, type: "EXPORT", source: "MANUAL" }),
      ],
    });
    inventoryMocks.updateTransaction.mockResolvedValue({ ...tx, quantity: 12 });

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");
    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));

    const editButtons = await screen.findAllByRole("button", { name: "Chỉnh sửa lô nhập kho" });
    expect(editButtons).toHaveLength(2);

    await user.click(editButtons[0]);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Chỉnh sửa lô nhập" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Sản phẩm")).toBeDisabled();
    expect(within(dialog).getByLabelText("Sản phẩm")).toHaveValue("Áo thun");
    expect(within(dialog).getByLabelText("Phân loại")).toBeDisabled();
    expect(within(dialog).getByLabelText("Phân loại")).toHaveValue("Đen");

    const quantityInput = within(dialog).getByLabelText("Số lượng");
    await user.clear(quantityInput);
    await user.type(quantityInput, "12");
    await user.click(within(dialog).getByRole("button", { name: "Lưu lô nhập" }));

    await waitFor(() =>
      expect(inventoryMocks.updateTransaction).toHaveBeenCalledWith(11, {
        importPrice: 100000,
        invoiceFile: "old.pdf",
        note: "old note",
        quantity: 12,
        transactionDate: "2026-07-01",
        updateLinkedOrdersCost: false,
      })
    );
  });

  it("asks for linked order cost confirmation before cascading an import price change", async () => {
    const user = userEvent.setup();
    const tx = manualImportTransaction();
    mockInventoryPageData({ transactions: [tx] });
    const linkedOrderError = Object.assign(new Error("Lô nhập này đã được dùng trong đơn hàng"), {
      code: "IMPORT_PRICE_LINKED_ORDERS",
      orders: ["ORD-001", "ORD-002"],
      status: 409,
    });
    inventoryMocks.updateTransaction
      .mockRejectedValueOnce(linkedOrderError)
      .mockResolvedValueOnce({ ...tx, importPrice: 120000 });

    render(<InventoryPage />);

    await screen.findAllByText("Áo thun");
    await user.click(screen.getByRole("tab", { name: "Lịch sử giao dịch kho" }));
    await user.click((await screen.findAllByRole("button", { name: "Chỉnh sửa lô nhập kho" }))[0]);

    const dialog = screen.getByRole("dialog");
    const priceInput = within(dialog).getByLabelText("Đơn giá nhập");
    await user.clear(priceInput);
    await user.type(priceInput, "120000");
    await user.click(within(dialog).getByRole("button", { name: "Lưu lô nhập" }));

    expect(await screen.findByText(/ORD-001, ORD-002/)).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Cập nhật cả giá vốn trên đơn hàng liên quan" }));
    await user.click(screen.getByRole("button", { name: "Tiếp tục" }));

    expect(await screen.findByText(/Thao tác này sẽ cập nhật giá vốn/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Xác nhận cập nhật" }));

    await waitFor(() =>
      expect(inventoryMocks.updateTransaction).toHaveBeenLastCalledWith(11, {
        importPrice: 120000,
        invoiceFile: "old.pdf",
        note: "old note",
        quantity: 10,
        transactionDate: "2026-07-01",
        updateLinkedOrdersCost: true,
      })
    );
  });
});
