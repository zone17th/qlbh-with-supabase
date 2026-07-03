import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AppModal } from "./AppModal";

describe("AppModal", () => {
  it("renders the shared modal shell used by add and edit forms", () => {
    render(
      <AppModal onClose={vi.fn()} title="Thêm mới">
        <button type="button">Lưu</button>
      </AppModal>,
    );

    const dialog = screen.getByRole("dialog");

    expect(dialog.parentElement).toHaveClass("fixed", "inset-0", "z-[70]", "px-3", "py-4", "sm:py-6");
    expect(dialog).toHaveClass("rounded-2xl", "border-divider", "shadow-soft-lg");
    expect(within(dialog).getByRole("heading", { name: "Thêm mới" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Đóng" })).toHaveClass("h-9", "w-9");
  });
});
