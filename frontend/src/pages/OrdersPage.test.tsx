import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("uses a fixed desktop create width and a mobile create FAB", async () => {
    const user = userEvent.setup();
    mockOrdersPageData();

    render(<OrdersPage />);

    const createButton = screen.getByRole("button", { name: "Tạo đơn hàng mới" });
    const mobileCreateButton = screen.getByRole("button", { name: "Tạo đơn hàng mới trên mobile" });

    expect(createButton).toHaveClass("hidden", "sm:flex", "sm:w-56");
    expect(mobileCreateButton).toHaveClass("bottom-28", "mobile-create-fab", "sm:hidden");
    expect(within(mobileCreateButton).getByText("Tạo đơn hàng")).toHaveClass("mobile-create-fab__label");

    await user.click(mobileCreateButton);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tạo Đơn hàng mới" })).toBeInTheDocument();
  });

  it("separates mobile extra cost rows into distinct cards", async () => {
    const user = userEvent.setup();
    mockOrdersPageData();

    render(<OrdersPage />);

    const createButton = screen.getAllByRole("button").find((button) => button.className.includes("sm:w-56"));
    if (!createButton) throw new Error("Create order button not found");
    await user.click(createButton);

    const dialog = screen.getByRole("dialog");
    const addCostButton = within(dialog)
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-label")?.toLowerCase().includes("chi"));
    if (!addCostButton) throw new Error("Add extra cost button not found");

    await user.click(addCostButton);
    await user.click(addCostButton);

    const mobileList = screen.getByTestId("mobile-extra-cost-list");
    expect(mobileList).toHaveClass("space-y-3");
    expect(mobileList).not.toHaveClass("divide-y");
    expect(screen.getAllByTestId("mobile-extra-cost-card")[0]).toHaveClass(
      "rounded-xl",
      "border",
      "bg-canvas/40",
    );
  });

  it("separates mobile order item rows into distinct cards", async () => {
    const user = userEvent.setup();
    mockOrdersPageData();

    render(<OrdersPage />);

    const createButton = screen.getAllByRole("button").find((button) => button.className.includes("sm:w-56"));
    if (!createButton) throw new Error("Create order button not found");
    await user.click(createButton);

    const mobileList = screen.getByTestId("mobile-order-item-list");
    expect(mobileList).toHaveClass("space-y-3");
    expect(mobileList).not.toHaveClass("divide-y");
    expect(screen.getAllByTestId("mobile-order-item-card")[0]).toHaveClass(
      "rounded-xl",
      "border",
      "bg-canvas/40",
    );
  });

  it("right-aligns mobile order item numeric inputs consistently", async () => {
    const user = userEvent.setup();
    mockOrdersPageData();

    render(<OrdersPage />);

    const createButton = screen.getAllByRole("button").find((button) => button.className.includes("sm:w-56"));
    if (!createButton) throw new Error("Create order button not found");
    await user.click(createButton);

    const card = screen.getByTestId("mobile-order-item-card");
    const numericInputs = Array.from(card.querySelectorAll("input"));

    expect(numericInputs).toHaveLength(4);
    expect(numericInputs.every((input) => input.className.includes("text-right"))).toBe(true);
  });

  it("keeps the mobile delete action beside the matching order total", async () => {
    orderMocks.list.mockResolvedValue({
      items: [
        {
          id: 7,
          orderCode: "ORD-MOBILE-DELETE",
          customerName: "Phuong Le",
          customerAddress: "Ha Noi",
          customerPhone: "0900000000",
          orderDate: "2026-07-21",
          saleDate: "2026-07-21",
          status: "COMPLETED",
          orderType: "ONLINE",
          note: null,
          subTotal: 200000,
          discountAmount: 0,
          extraCostTotal: 0,
          shippingFee: 0,
          totalAmount: 200000,
          estimatedCostTotal: 100000,
          projectedProfit: 100000,
          items: [],
          extraCosts: [],
          shippingHistory: [],
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 5000, totalElements: 0, totalPages: 0 });
    shippingMocks.list.mockResolvedValue({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });

    render(<OrdersPage />);

    const card = await screen.findByTestId("mobile-order-card");
    const headerActions = within(card).getByTestId("mobile-order-card-header-actions");
    const totalActions = within(card).getByTestId("mobile-order-card-total-actions");

    expect(within(headerActions).queryByRole("button", { name: "Xóa đơn hàng" })).not.toBeInTheDocument();
    expect(within(totalActions).getByText(/200\.000/)).toBeInTheDocument();
    expect(within(totalActions).getByRole("button", { name: "Xóa đơn hàng" })).toBeInTheDocument();
    expect(within(card).queryByTestId("mobile-order-card-footer-actions")).not.toBeInTheDocument();
  });

  it("uses the shared page navigation and reloads when page size changes", async () => {
    const user = userEvent.setup();
    orderMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 25, totalPages: 2 });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 5000, totalElements: 0, totalPages: 0 });
    shippingMocks.list.mockResolvedValue({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });

    render(<OrdersPage />);

    expect(await screen.findByText("Hiển thị 1-20 / 25")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Số trang" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang đầu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang cuối" })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Số dòng mỗi trang" }), "50");

    await waitFor(() => {
      expect(orderMocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0, size: 50 }));
    });
  });

  it("shows the selected import lot in order detail when the lot is absent from current import options", async () => {
    const user = userEvent.setup();
    orderMocks.list.mockResolvedValue({
      items: [
        {
          id: 1,
          orderCode: "ORD-TEST-001",
          customerName: "Minh Truong",
          customerAddress: "Ha Noi",
          customerPhone: "0900000000",
          orderDate: "2026-07-21",
          saleDate: "2026-07-21",
          status: "CREATED",
          orderType: "ONLINE",
          note: null,
          subTotal: 350000,
          discountAmount: 0,
          extraCostTotal: 0,
          shippingFee: 0,
          totalAmount: 350000,
          estimatedCostTotal: 163630,
          projectedProfit: 186370,
          items: [
            {
              id: 11,
              productId: 56,
              productName: "Aula Win60 HE",
              variantName: "Den",
              importTransactionId: 38,
              importTransactionDate: "2026-03-13",
              importUnitPrice: 163630,
              quantity: 1,
              sellableQuantity: 2,
              unitSalePrice: 350000,
              discountAmount: 0,
              warrantyMonths: 1,
              lineTotal: 350000,
            },
          ],
          extraCosts: [],
          shippingHistory: [],
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    catalogMocks.products.mockResolvedValue({
      items: [
        {
          id: 56,
          name: "Aula Win60 HE",
          categoryId: 1,
          categoryName: "Keyboard",
          warrantyMonths: 1,
          note: null,
          variants: [{ id: 7, variantName: "Den" }],
        },
      ],
      page: 0,
      size: 5000,
      totalElements: 1,
      totalPages: 1,
    });
    shippingMocks.list.mockResolvedValue({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });
    inventoryMocks.importOptions.mockResolvedValue([
      {
        id: 73,
        productId: 56,
        productName: "Aula Win60 HE",
        variantName: "Den",
        importPrice: 278140,
        quantity: 1,
        sellableQuantity: 1,
        transactionDate: "2026-03-26",
        batchCode: "IMP-8BC93E52",
      },
    ]);

    render(<OrdersPage />);

    const orderButtons = await screen.findAllByRole("button", { name: "ORD-TEST-001" });
    await user.click(orderButtons[0]);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("combobox", { name: "Lô tham chiếu" }).some((combobox) =>
      combobox.textContent?.includes("#38") &&
      combobox.textContent.includes("13-03-2026") &&
      combobox.textContent.includes("163.630"),
    )).toBe(true);
  });
});
