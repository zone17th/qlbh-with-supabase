import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

vi.mock("../components/DatePicker", () => ({
  DatePicker: ({ value, onChange, placeholder = "dd/mm/yyyy", max, min }: { value: string; onChange: (value: string) => void; placeholder?: string; max?: string; min?: string }) => (
    <input
      aria-label={placeholder}
      data-testid="shared-date-picker"
      max={max}
      min={min}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  ),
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
    expect(searchButton).toHaveClass("sm:shrink-0");
    expect(searchButton.closest(".grid")).toHaveClass("sm:w-max");
    expect(resetButton).toHaveClass("w-12");
    expect(resetButton).toHaveClass("sm:shrink-0");
    expect(within(resetButton).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");
  });

  it("uses icon-only order actions with descriptive tooltips", async () => {
    mockOrdersPageData();
    orderMocks.list.mockResolvedValue({
      items: [{
        id: 21,
        orderCode: "ORD-ACTIONS",
        customerName: "Minh Truong",
        customerAddress: "Ha Noi",
        customerPhone: "0900000000",
        orderDate: "2026-07-23",
        saleDate: "2026-07-23",
        status: "CREATED",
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
      }],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });

    render(<OrdersPage />);

    const orderButton = (await screen.findAllByRole("button", { name: "ORD-ACTIONS" }))
      .find((button) => button.closest("tr"));
    const row = orderButton?.closest("tr");
    if (!row) throw new Error("Order row not found");

    const actionCell = within(row).getAllByRole("cell")[6];
    const actionButtons = within(actionCell).getAllByRole("button");
    const actionRail = actionCell.querySelector("div");

    expect(actionButtons).toHaveLength(4);
    expect(actionRail).toHaveClass("ml-auto", "w-fit");
    expect(actionButtons.every((button) => button.textContent?.trim() === "")).toBe(true);
    expect(actionButtons.every((button) => button.title === button.getAttribute("aria-label"))).toBe(true);
    expect(actionButtons.every((button) => button.title.length > 0)).toBe(true);
  });

  it("filters orders by sale date range with the shared date picker", async () => {
    const user = userEvent.setup();
    mockOrdersPageData();

    render(<OrdersPage />);

    expect(screen.getByRole("group", { name: "Ngày lên đơn" })).toBeInTheDocument();
    const datePickers = screen.getAllByTestId("shared-date-picker");
    expect(datePickers).toHaveLength(2);
    expect(datePickers[0]).toHaveAttribute("placeholder", "Từ");
    expect(datePickers[1]).toHaveAttribute("placeholder", "Đến");

    fireEvent.change(datePickers[0], { target: { value: "2026-07-01" } });
    expect(datePickers[1]).toHaveValue("2026-07-01");
    expect(datePickers[1]).toHaveAttribute("min", "2026-07-01");

    fireEvent.change(datePickers[1], { target: { value: "2026-07-31" } });
    expect(datePickers[0]).toHaveAttribute("max", "2026-07-31");
    await user.click(screen.getByRole("button", { name: "Tìm kiếm đơn hàng" }));

    await waitFor(() => {
      expect(orderMocks.list).toHaveBeenLastCalledWith(expect.objectContaining({
        saleDateFrom: "2026-07-01",
        saleDateTo: "2026-07-31",
      }));
    });

    await user.click(screen.getByRole("button", { name: "Làm mới bộ lọc đơn hàng" }));

    await waitFor(() => {
      expect(orderMocks.list).toHaveBeenLastCalledWith(expect.objectContaining({
        saleDateFrom: undefined,
        saleDateTo: undefined,
      }));
    });

    expect(datePickers[0]).toHaveValue("");
    expect(datePickers[1]).toHaveValue("");

    fireEvent.change(datePickers[1], { target: { value: "2026-08-15" } });
    expect(datePickers[0]).toHaveValue("2026-08-15");
    expect(datePickers[0]).toHaveAttribute("max", "2026-08-15");

    fireEvent.change(datePickers[0], { target: { value: "2026-08-20" } });
    expect(datePickers[1]).toHaveValue("2026-08-20");
    expect(datePickers[1]).toHaveAttribute("min", "2026-08-20");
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

  it("keeps every mobile order action in one non-wrapping rail", async () => {
    orderMocks.list.mockResolvedValue({
      items: [{
        id: 8,
        orderCode: "ORD-MOBILE-ACTIONS",
        customerName: "Phuong Le",
        customerAddress: "Ha Noi",
        customerPhone: "0900000000",
        orderDate: "2026-07-21",
        saleDate: "2026-07-21",
        status: "PACKAGED",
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
      }],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 5000, totalElements: 0, totalPages: 0 });
    shippingMocks.list.mockResolvedValue({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });

    render(<OrdersPage />);

    const card = await screen.findByTestId("mobile-order-card");
    const header = within(card).getByTestId("mobile-order-card-header");
    const actionRail = within(header).getByTestId("mobile-order-action-rail");

    expect(actionRail).toHaveClass("flex-nowrap");
    expect(within(actionRail).getAllByRole("button")).toHaveLength(3);
    expect(within(card).queryByTestId("mobile-order-card-footer-actions")).not.toBeInTheDocument();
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
    const totalActions = within(card).getByTestId("mobile-order-card-total-actions");
    const badgeGroup = within(card).getByTestId("order-badges");
    const header = within(card).getByTestId("mobile-order-card-header");

    expect(within(badgeGroup).getByText("Hoàn thành")).toBeInTheDocument();
    expect(within(totalActions).getByText(/200\.000/)).toBeInTheDocument();
    expect(totalActions).not.toHaveClass("border-t");
    expect(within(header).getByRole("button", { name: "Xóa đơn hàng" })).toBeInTheDocument();
    expect(within(totalActions).queryByTestId("mobile-order-action-rail")).not.toBeInTheDocument();
    expect(within(card).queryByTestId("mobile-order-card-footer-actions")).not.toBeInTheDocument();
  });

  it("shows address and product summary on mobile order cards", async () => {
    orderMocks.list.mockResolvedValue({
      items: [{
        id: 9,
        orderCode: "ORD-MOBILE-DETAILS",
        customerName: "Phuong Le",
        customerAddress: "12 Nguyễn Trãi, Hà Nội",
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
        items: [{
          id: 1,
          productId: 56,
          productName: "Aula Win60 HE",
          variantName: "Đen",
          quantity: 2,
          unitSalePrice: 100000,
          discountAmount: 0,
          lineTotal: 200000,
        }],
        extraCosts: [],
        shippingHistory: [],
      }],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 5000, totalElements: 0, totalPages: 0 });
    shippingMocks.list.mockResolvedValue({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });

    render(<OrdersPage />);

    const card = await screen.findByTestId("mobile-order-card");
    const customerRow = within(card).getByTestId("mobile-order-customer-row");
    const customerAddress = within(card).getByText("12 Nguyễn Trãi, Hà Nội");
    const productLabel = within(card).getByText("Sản phẩm");
    expect(within(card).queryByText("Địa chỉ")).not.toBeInTheDocument();
    expect(within(card).getByTestId("order-meta")).toHaveClass("items-baseline");
    expect(customerRow).toHaveClass("flex", "items-baseline", "gap-4");
    expect(customerRow).toContainElement(within(card).getByText("Phuong Le"));
    expect(customerRow).toContainElement(customerAddress);
    expect(customerAddress).toHaveClass("flex-1", "text-left");
    expect(productLabel).toHaveClass("font-bold", "leading-5");
    expect(productLabel.parentElement).toHaveClass("flex", "items-baseline");
    expect(within(card).getByText("Aula Win60 HE - Đen x2")).toBeInTheDocument();
  });

  it("shows customer address after customer with two-line clamp and tooltip in the desktop order list", async () => {
    const address = "Số 12 ngõ 34 đường Nguyễn Trãi, phường Thanh Xuân Trung, quận Thanh Xuân, Hà Nội";
    const productSummary = "Aula Win60 HE - Đen x1; Keychron K2 - Brown x2";
    orderMocks.list.mockResolvedValue({
      items: [
        {
          id: 12,
          orderCode: "ORD-ADDRESS",
          customerName: "Minh Truong",
          customerAddress: address,
          customerPhone: "0900000000",
          orderDate: "2026-07-23",
          saleDate: "2026-07-23",
          status: "CREATED",
          orderType: "IN_STORE",
          note: null,
          subTotal: 200000,
          discountAmount: 0,
          extraCostTotal: 0,
          shippingFee: 0,
          totalAmount: 200000,
          estimatedCostTotal: 100000,
          projectedProfit: 100000,
          items: [
            {
              id: 121,
              productId: 56,
              productName: "Aula Win60 HE",
              variantName: "Đen",
              importTransactionId: 38,
              importTransactionDate: "2026-03-13",
              importUnitPrice: 100000,
              quantity: 1,
              sellableQuantity: 2,
              unitSalePrice: 100000,
              discountAmount: 0,
              warrantyMonths: 1,
              lineTotal: 100000,
            },
            {
              id: 122,
              productId: 57,
              productName: "Keychron K2",
              variantName: "Brown",
              importTransactionId: 39,
              importTransactionDate: "2026-03-14",
              importUnitPrice: 50000,
              quantity: 2,
              sellableQuantity: 5,
              unitSalePrice: 50000,
              discountAmount: 0,
              warrantyMonths: 1,
              lineTotal: 100000,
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
    catalogMocks.products.mockResolvedValue({ items: [], page: 0, size: 5000, totalElements: 0, totalPages: 0 });
    shippingMocks.list.mockResolvedValue({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 });

    render(<OrdersPage />);

    const addressCell = (await screen.findAllByText(address)).find((element) => element.closest("tr"));
    const productCell = screen.getAllByText(productSummary).find((element) => element.closest("tr"));
    if (!addressCell || !productCell) throw new Error("Desktop order cells not found");
    const row = addressCell.closest("tr");
    if (!row) throw new Error("Order row not found");
    const cells = within(row).getAllByRole("cell");
    const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);

    expect(headers).toEqual(["Mã đơn", "Khách", "Địa chỉ", "Sản phẩm", "KH thanh toán", "Lợi nhuận", "Thao tác"]);
    const orderTypeBadge = within(cells[0]).getByText("Offline");
    const statusBadge = within(cells[0]).getByText("Mới tạo");
    const badgeGroup = within(cells[0]).getByTestId("order-badges");
    const orderMeta = within(cells[0]).getByTestId("order-meta");
    expect(orderTypeBadge).toBeInTheDocument();
    expect(orderTypeBadge.closest("button")).toBeNull();
    expect(statusBadge.closest("button")).toBeNull();
    expect(orderMeta).toHaveTextContent("23-07-2026");
    expect(orderMeta).toHaveClass("items-baseline");
    expect(badgeGroup).toHaveClass("items-baseline");
    expect(orderMeta).toContainElement(badgeGroup);
    expect(within(cells[4]).getByText(/200\.000/)).toBeInTheDocument();
    expect(within(cells[5]).getByText(/100\.000/)).toBeInTheDocument();
    expect(addressCell).toHaveClass("line-clamp-2");
    expect(addressCell).not.toHaveClass("truncate");
    expect(addressCell).toHaveAttribute("title", address);
    expect(productCell).toHaveClass("line-clamp-2");
    expect(productCell).not.toHaveClass("truncate");
    expect(productCell).toHaveAttribute("title", productSummary);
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

  it("shows actual shipping costs as an old and new comparison in order detail", async () => {
    const user = userEvent.setup();
    orderMocks.list.mockResolvedValue({
      items: [
        {
          id: 31,
          orderCode: "ORD-SHIP-COST",
          customerName: "Minh Truong",
          customerAddress: "Ha Noi",
          customerPhone: "0900000000",
          orderDate: "2026-07-23",
          saleDate: "2026-07-23",
          status: "SHIPPING",
          orderType: "ONLINE",
          note: null,
          subTotal: 900000,
          discountAmount: 0,
          extraCostTotal: 0,
          shippingFee: 50000,
          totalAmount: 950000,
          estimatedCostTotal: 600000,
          projectedProfit: 300000,
          actualShippingFee: 90000,
          additionalCost: 12000,
          actualProfit: 248000,
          items: [
            {
              id: 71,
              productId: 56,
              productName: "Aula Win60 HE",
              variantName: "Den",
              importTransactionId: 38,
              importTransactionDate: "2026-03-13",
              importUnitPrice: 600000,
              quantity: 1,
              sellableQuantity: 2,
              unitSalePrice: 900000,
              discountAmount: 0,
              warrantyMonths: 1,
              lineTotal: 900000,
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
    inventoryMocks.importOptions.mockResolvedValue([]);

    render(<OrdersPage />);

    const orderButtons = await screen.findAllByRole("button", { name: "ORD-SHIP-COST" });
    await user.click(orderButtons[0]);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Chi phí giao hàng thực tế")).toBeInTheDocument();
    expect(within(dialog).getByText("Khách hàng cần thanh toán không đổi")).toBeInTheDocument();
    expect(within(dialog).getByText("Phí ship")).toBeInTheDocument();
    expect(within(dialog).getAllByText(/50\.000/).length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getByText(/90\.000/)).toBeInTheDocument();
    expect(within(dialog).getByText("Chi phí phát sinh")).toBeInTheDocument();
    expect(within(dialog).getByText(/12\.000/)).toBeInTheDocument();
    expect(within(dialog).getByText("Lợi nhuận")).toBeInTheDocument();
    expect(within(dialog).getAllByText(/300\.000/).length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getByText(/248\.000/)).toBeInTheDocument();
    expect(within(dialog).getAllByText(/950\.000/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows the newest order history entry first in order detail", async () => {
    const user = userEvent.setup();
    orderMocks.list.mockResolvedValue({
      items: [
        {
          id: 41,
          orderCode: "ORD-HISTORY",
          customerName: "Minh Truong",
          customerAddress: "Ha Noi",
          customerPhone: "0900000000",
          orderDate: "2026-07-30",
          saleDate: "2026-07-30",
          status: "SHIPPING",
          orderType: "ONLINE",
          note: null,
          subTotal: 500000,
          discountAmount: 0,
          extraCostTotal: 0,
          shippingFee: 30000,
          totalAmount: 530000,
          estimatedCostTotal: 300000,
          projectedProfit: 200000,
          items: [],
          extraCosts: [],
          shippingHistory: [
            {
              id: 1,
              status: "CREATED",
              changedAt: "2026-07-30T01:00:00.000Z",
              note: "Tạo đơn hàng",
            },
            {
              id: 2,
              status: "PACKAGED",
              changedAt: "2026-07-30T02:00:00.000Z",
              note: "Đã đóng gói",
            },
            {
              id: 3,
              status: "SHIPPING",
              changedAt: "2026-07-30T03:00:00.000Z",
              note: "Cập nhật trạng thái sang SHIPPING",
            },
            {
              id: 4,
              status: "SHIPPING",
              changedAt: "2026-07-30T03:00:01.000Z",
              note: "Bắt đầu giao hàng",
            },
          ],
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

    const orderButtons = await screen.findAllByRole("button", { name: "ORD-HISTORY" });
    await user.click(orderButtons[0]);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Lịch sử đơn hàng")).toBeInTheDocument();

    const historyItems = within(dialog).getAllByTestId("order-history-item");
    expect(historyItems).toHaveLength(3);
    expect(within(historyItems[0]).getByText("Đang giao")).toBeInTheDocument();
    expect(within(historyItems[0]).getByText("Bắt đầu giao hàng")).toBeInTheDocument();
    expect(within(historyItems[0]).getByText(/30\/07\/2026/)).toBeInTheDocument();
    expect(within(historyItems[2]).getByText("Mới tạo")).toBeInTheDocument();
  });
});
