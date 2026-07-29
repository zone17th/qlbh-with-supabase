import { ArrowRight } from "lucide-react";
import { DatePicker } from "./DatePicker";

interface Props {
  fromValue: string;
  toValue: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  label?: string;
  className?: string;
  disabled?: boolean;
  min?: string;
  max?: string;
  fromPlaceholder?: string;
  toPlaceholder?: string;
}

function earlierDate(first?: string, second?: string): string | undefined {
  if (!first) return second;
  if (!second) return first;
  return first < second ? first : second;
}

function laterDate(first?: string, second?: string): string | undefined {
  if (!first) return second;
  if (!second) return first;
  return first > second ? first : second;
}

export function DateRangePicker({
  fromValue,
  toValue,
  onFromChange,
  onToChange,
  label,
  className = "",
  disabled,
  min,
  max,
  fromPlaceholder = "Từ",
  toPlaceholder = "Đến",
}: Props) {
  function handleFromChange(value: string) {
    onFromChange(value);
    if (value && (!toValue || toValue < value)) onToChange(value);
  }

  function handleToChange(value: string) {
    onToChange(value);
    if (value && (!fromValue || fromValue > value)) onFromChange(value);
  }

  const groupLabel = label || "Khoảng ngày";

  return (
    <div aria-label={groupLabel} className={`flex min-w-0 flex-col ${className}`} role="group">
      {label && <div className="mb-1 text-sm font-medium text-ink/80">{label}</div>}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center rounded-lg border border-divider bg-white transition focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-400/30">
        <DatePicker
          className="min-w-0"
          disabled={disabled}
          inputClassName="border-0 bg-transparent rounded-none focus:ring-0 disabled:bg-transparent"
          max={earlierDate(max, toValue || undefined)}
          min={min}
          onChange={handleFromChange}
          placeholder={fromPlaceholder}
          showIcon={false}
          value={fromValue}
        />
        <ArrowRight aria-hidden="true" className="shrink-0 text-disabled" size={14} />
        <DatePicker
          className="min-w-0"
          disabled={disabled}
          inputClassName="border-0 bg-transparent rounded-none pr-9 focus:ring-0 disabled:bg-transparent"
          max={max}
          min={laterDate(min, fromValue || undefined)}
          onChange={handleToChange}
          placeholder={toPlaceholder}
          value={toValue}
        />
      </div>
    </div>
  );
}
