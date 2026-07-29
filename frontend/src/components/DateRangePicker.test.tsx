import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  cleanup();
});

vi.mock("./DatePicker", () => ({
  DatePicker: ({
    max,
    min,
    onChange,
    placeholder,
    value,
  }: {
    max?: string;
    min?: string;
    onChange: (value: string) => void;
    placeholder?: string;
    value: string;
  }) => (
    <input
      aria-label={placeholder}
      max={max}
      min={min}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  ),
}));

import { DateRangePicker } from "./DateRangePicker";

describe("DateRangePicker", () => {
  it("renders a shared range field and fills the missing endpoint", () => {
    const onFromChange = vi.fn();
    const onToChange = vi.fn();

    render(
      <DateRangePicker
        fromValue=""
        label="Ngày lên đơn"
        onFromChange={onFromChange}
        onToChange={onToChange}
        toValue=""
      />,
    );

    expect(screen.getByRole("group", { name: "Ngày lên đơn" })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Từ"), { target: { value: "2026-07-15" } });

    expect(onFromChange).toHaveBeenCalledWith("2026-07-15");
    expect(onToChange).toHaveBeenCalledWith("2026-07-15");
  });

  it("constrains each endpoint using the selected opposite endpoint", () => {
    render(
      <DateRangePicker
        fromValue="2026-07-15"
        label="Ngày giao dịch"
        onFromChange={vi.fn()}
        onToChange={vi.fn()}
        toValue="2026-07-20"
      />,
    );

    expect(screen.getByPlaceholderText("Từ")).toHaveAttribute("max", "2026-07-20");
    expect(screen.getByPlaceholderText("Đến")).toHaveAttribute("min", "2026-07-15");
  });
});
