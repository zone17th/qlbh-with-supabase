import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";

import { SearchableMultiSelect } from "./SearchableMultiSelect";

afterEach(() => cleanup());

const options = [
  { value: 1, label: "Áo sơ mi trắng" },
  { value: 2, label: "Quần jeans xanh" },
  { value: 3, label: "Túi canvas" },
];

function TestMultiSelect() {
  const [values, setValues] = useState<number[]>([]);
  return (
    <SearchableMultiSelect
      clearAllLabel="Xóa tất cả sản phẩm"
      label="Sản phẩm"
      onChange={setValues}
      options={options}
      placeholder="Tất cả sản phẩm"
      values={values}
    />
  );
}

describe("SearchableMultiSelect", () => {
  it("selects multiple options and keeps the menu open", async () => {
    const user = userEvent.setup();
    render(<TestMultiSelect />);

    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    const listbox = screen.getByRole("listbox", { name: "Sản phẩm" });
    await user.click(within(listbox).getByRole("option", { name: "Áo sơ mi trắng" }));
    await user.click(within(listbox).getByRole("option", { name: "Quần jeans xanh" }));

    expect(screen.getByRole("listbox", { name: "Sản phẩm" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bỏ Áo sơ mi trắng" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bỏ Quần jeans xanh" })).toBeInTheDocument();
  });

  it("removes one chip or clears all selected values", async () => {
    const user = userEvent.setup();
    render(<TestMultiSelect />);

    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    await user.click(screen.getByRole("option", { name: "Áo sơ mi trắng" }));
    await user.click(screen.getByRole("option", { name: "Quần jeans xanh" }));
    await user.click(screen.getByRole("button", { name: "Bỏ Áo sơ mi trắng" }));

    expect(screen.queryByRole("button", { name: "Bỏ Áo sơ mi trắng" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bỏ Quần jeans xanh" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Xóa tất cả sản phẩm" }));
    expect(screen.getByRole("combobox", { name: "Sản phẩm" })).toHaveTextContent("Tất cả sản phẩm");
  });

  it("filters options without requiring Vietnamese diacritics", async () => {
    const user = userEvent.setup();
    render(<TestMultiSelect />);

    await user.click(screen.getByRole("combobox", { name: "Sản phẩm" }));
    await user.type(screen.getByPlaceholderText("Tìm kiếm..."), "quan jeans");

    const listbox = screen.getByRole("listbox", { name: "Sản phẩm" });
    expect(within(listbox).getByRole("option", { name: "Quần jeans xanh" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: "Áo sơ mi trắng" })).not.toBeInTheDocument();
  });
});
