import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Pagination } from "./Pagination";

afterEach(() => cleanup());

describe("Pagination", () => {
  it("lets users jump to a page number", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<Pagination page={0} totalPages={5} onChange={onChange} />);

    const pageInput = screen.getByRole("spinbutton", { name: "Số trang" });
    await user.clear(pageInput);
    await user.type(pageInput, "3{Enter}");

    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("lets users choose a page size when configured", async () => {
    const user = userEvent.setup();
    const onPageSizeChange = vi.fn();

    render(
      <Pagination
        page={0}
        pageSize={20}
        totalPages={5}
        onChange={vi.fn()}
        onPageSizeChange={onPageSizeChange}
      />,
    );

    await user.selectOptions(screen.getByRole("combobox", { name: "Số dòng mỗi trang" }), "50");

    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it("shows the result range and lets users jump to first or last page", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Pagination
        page={1}
        pageSize={20}
        totalElements={46}
        totalPages={3}
        onChange={onChange}
        onPageSizeChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Hiển thị 21-40 / 46")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Trang đầu" }));
    await user.click(screen.getByRole("button", { name: "Trang cuối" }));

    expect(onChange).toHaveBeenNthCalledWith(1, 0);
    expect(onChange).toHaveBeenNthCalledWith(2, 2);
  });
});
