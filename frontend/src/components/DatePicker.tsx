import { format, parseISO, isValid } from "date-fns";
import { vi } from "date-fns/locale";
import { Calendar } from "lucide-react";
import ReactDatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

interface Props {
  value: string; // YYYY-MM-DD
  onChange: (val: string) => void;
  disabled?: boolean;
  className?: string;
  max?: string;
  min?: string;
  placeholder?: string;
  inputClassName?: string;
  showIcon?: boolean;
}

export function DatePicker({
  value,
  onChange,
  disabled,
  className = "",
  max,
  min,
  placeholder = "dd/mm/yyyy",
  inputClassName = "",
  showIcon = true,
}: Props) {
  // Chuyển chuỗi yyyy-mm-dd thành Date object, nếu không hợp lệ thì trả về null
  const selectedDate = value ? parseISO(value) : null;
  const isValidDate = selectedDate && isValid(selectedDate);
  const maxDate = max ? parseISO(max) : null;
  const minDate = min ? parseISO(min) : null;

  return (
    <div className={`relative flex items-center ${className}`}>
      <ReactDatePicker
        selected={isValidDate ? selectedDate : null}
        onChange={(date: Date | null) => {
          if (date) {
            onChange(format(date, "yyyy-MM-dd"));
          } else {
            onChange("");
          }
        }}
        calendarClassName="app-date-picker-calendar"
        dateFormat="dd/MM/yyyy"
        dropdownMode="select"
        locale={vi}
        maxDate={maxDate && isValid(maxDate) ? maxDate : undefined}
        minDate={minDate && isValid(minDate) ? minDate : undefined}
        showMonthDropdown
        showYearDropdown
        disabled={disabled}
        placeholderText={placeholder}
        popperClassName="app-date-picker-popper"
        className={`w-full px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 disabled:bg-brand-100/40 disabled:cursor-not-allowed ${inputClassName}`}
        wrapperClassName="w-full"
      />
      {showIcon && <Calendar size={16} className="absolute right-3 text-disabled pointer-events-none" />}
    </div>
  );
}
