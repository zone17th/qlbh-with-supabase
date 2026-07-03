import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const datePickerMock = vi.hoisted(() => ({
  props: null as any,
}));

vi.mock("react-datepicker", () => ({
  default: (props: any) => {
    datePickerMock.props = props;
    return (
      <input
        aria-label="date-picker"
        value={props.selected ? "03/07/2026" : ""}
        onChange={() => props.onChange(new Date(2026, 6, 4))}
      />
    );
  },
}));

import { DatePicker } from "./DatePicker";

describe("DatePicker", () => {
  it("uses Vietnamese date display with month and year dropdowns", () => {
    const onChange = vi.fn();

    render(<DatePicker max="2026-12-31" onChange={onChange} value="2026-07-03" />);

    expect(screen.getByLabelText("date-picker")).toHaveValue("03/07/2026");
    expect(datePickerMock.props.dateFormat).toBe("dd/MM/yyyy");
    expect(datePickerMock.props.showMonthDropdown).toBe(true);
    expect(datePickerMock.props.showYearDropdown).toBe(true);
    expect(datePickerMock.props.dropdownMode).toBe("select");
    expect(datePickerMock.props.calendarClassName).toBe("app-date-picker-calendar");
    expect(datePickerMock.props.popperClassName).toBe("app-date-picker-popper");
    expect(datePickerMock.props.maxDate).toEqual(new Date(2026, 11, 31));

    fireEvent.change(screen.getByLabelText("date-picker"), { target: { value: "04/07/2026" } });

    expect(onChange).toHaveBeenCalledWith("2026-07-04");
  });
});
