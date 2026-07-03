import { cleanup, render, screen } from "@testing-library/react";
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
});
