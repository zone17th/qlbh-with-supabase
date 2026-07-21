import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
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

    const createButton = screen.getByRole("button", { name: "Tạo đơn vị" });
    const searchInput = screen.getByPlaceholderText("Tên đơn vị...");

    expect(createButton.compareDocumentPosition(searchInput)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole("button", { name: /Làm mới/ })).toBeInTheDocument();
  });

  it("places the create action in the page header like the users page", () => {
    serviceMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    render(<ShippingProvidersPage />);

    const heading = screen.getByRole("heading", { name: "Đơn vị giao hàng" });
    const createButton = screen.getByRole("button", { name: "Tạo đơn vị" });
    const mobileCreateButton = screen.getByRole("button", { name: "Tạo đơn vị trên mobile" });
    const searchInput = screen.getByPlaceholderText("Tên đơn vị...");

    expect(createButton).toHaveClass("hidden", "sm:inline-flex", "sm:w-56");
    expect(mobileCreateButton).toHaveClass("bottom-28", "mobile-create-fab", "sm:hidden");
    expect(within(mobileCreateButton).getByText("Tạo đơn vị")).toHaveClass("mobile-create-fab__label");
    expect(heading.parentElement?.parentElement?.contains(createButton)).toBe(true);
    expect(createButton.compareDocumentPosition(searchInput)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("opens the create form in a modal instead of rendering it inline", async () => {
    const user = userEvent.setup();
    serviceMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    render(<ShippingProvidersPage />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Tạo đơn vị giao hàng mới/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tạo đơn vị trên mobile" }));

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

    await user.click(screen.getByRole("button", { name: "Tạo đơn vị" }));

    const formReset = screen.getByRole("button", { name: "Làm mới biểu mẫu đơn vị giao hàng" });
    expect(formReset).toHaveClass("w-12");
    expect(within(formReset).getByText("Làm mới")).toHaveClass("hidden", "sm:inline");
  });

  it("uses the shared page navigation and reloads when page size changes", async () => {
    const user = userEvent.setup();
    serviceMocks.list.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 42, totalPages: 3 });

    render(<ShippingProvidersPage />);

    expect(await screen.findByText("Hiển thị 1-20 / 42")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Số trang" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang đầu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trang cuối" })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Số dòng mỗi trang" }), "50");

    await waitFor(() => {
      expect(serviceMocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0, size: 50 }));
    });
  });
});
