import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SearchableSelect } from "./SearchableSelect";

afterEach(() => cleanup());

const options = [
  { value: 1, label: "Áo sơ mi trắng" },
  { value: 2, label: "Quần jeans xanh" },
  { value: 3, label: "Túi canvas" },
];

describe("SearchableSelect", () => {
  it("filters options and selects a value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <SearchableSelect<number>
        label="Sản phẩm"
        onChange={onChange}
        options={options}
        placeholder="Chọn sản phẩm"
        value={0}
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    await user.type(screen.getByPlaceholderText("Tìm kiếm..."), "jeans");

    const listbox = screen.getByRole("listbox", { name: "Sản phẩm" });
    expect(within(listbox).getByRole("option", { name: "Quần jeans xanh" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: "Áo sơ mi trắng" })).not.toBeInTheDocument();

    await user.click(within(listbox).getByRole("option", { name: "Quần jeans xanh" }));

    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.queryByRole("listbox", { name: "Sản phẩm" })).not.toBeInTheDocument();
  });

  it("can clear an optional value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <SearchableSelect<number>
        clearLabel="Tất cả sản phẩm"
        label="Sản phẩm"
        onChange={onChange}
        options={options}
        placeholder="Tất cả sản phẩm"
        value={2}
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    await user.click(screen.getByRole("option", { name: "Tất cả sản phẩm" }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("shows an empty state when no option matches", async () => {
    const user = userEvent.setup();

    render(
      <SearchableSelect<number>
        label="Sản phẩm"
        onChange={vi.fn()}
        options={options}
        placeholder="Chọn sản phẩm"
        value={0}
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    await user.type(screen.getByPlaceholderText("Tìm kiếm..."), "không có");

    expect(screen.getByText("Không có kết quả phù hợp")).toBeInTheDocument();
  });

  it("can show a detailed selected label while keeping the option list compact", () => {
    render(
      <SearchableSelect<number>
        label="Lo tham chieu"
        onChange={vi.fn()}
        options={[{ value: 38, label: "#38", description: "13-03-2026 - con 2" }]}
        placeholder="Chon lo"
        selectedLabel="#38 - 13-03-2026 - gia nhap 163.630 VND - con 2"
        value={38}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Lo tham chieu" })).toHaveTextContent(
      "#38 - 13-03-2026 - gia nhap 163.630 VND - con 2",
    );
    expect(screen.getByText("#38 - 13-03-2026 - gia nhap 163.630 VND - con 2")).toHaveAttribute(
      "title",
      "#38 - 13-03-2026 - gia nhap 163.630 VND - con 2",
    );
  });

  it("keeps intentional line breaks in option descriptions so details remain visible", async () => {
    const user = userEvent.setup();
    const description = "IMP-3B07EBAF - 06-06-2026\ndon gia nhap 163.630 VND - con 2";

    render(
      <SearchableSelect<number>
        label="Lo tham chieu"
        onChange={vi.fn()}
        options={[{ value: 183, label: "#183", description }]}
        placeholder="Chon lo"
        value={null}
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "Lo tham chieu" }));

    const descriptionNode = screen.getByText((_, element) => element?.textContent === description);
    expect(descriptionNode).toHaveClass("whitespace-pre-line");
    expect(descriptionNode).not.toHaveClass("truncate");
  });
});
