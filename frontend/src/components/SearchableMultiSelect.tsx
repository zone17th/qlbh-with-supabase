import { Check, ChevronDown, Search, X } from "lucide-react";
import { type MouseEvent as ReactMouseEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { SearchableSelectOption } from "./SearchableSelect";
import { TruncatedText } from "./TruncatedText";

type MultiSelectValue = number | string;

type Props<T extends MultiSelectValue> = {
  buttonClassName?: string;
  className?: string;
  clearAllLabel?: string;
  disabled?: boolean;
  emptyText?: string;
  label: string;
  onChange: (values: T[]) => void;
  options: SearchableSelectOption<T>[];
  placeholder: string;
  searchPlaceholder?: string;
  values: T[];
};

const baseFieldClass =
  "flex min-h-[38px] w-full min-w-0 items-start gap-2 rounded-lg border border-divider bg-white px-2 py-1 text-left text-sm outline-none transition focus:ring-2 focus:ring-brand-400 disabled:bg-canvas disabled:text-muted";

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function SearchableMultiSelect<T extends MultiSelectValue>({
  buttonClassName = "",
  className = "",
  clearAllLabel = "Xóa tất cả lựa chọn",
  disabled = false,
  emptyText = "Không có kết quả phù hợp",
  label,
  onChange,
  options,
  placeholder,
  searchPlaceholder = "Tìm kiếm...",
  values,
}: Props<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0, width: 0, maxHeight: 256 });
  const fieldRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const selectedOptions = options.filter((option) => values.includes(option.value));

  const filteredOptions = useMemo(() => {
    const normalizedKeyword = normalizeSearchText(keyword);
    if (!normalizedKeyword) return options;

    return options.filter((option) =>
      normalizeSearchText(`${option.label} ${option.description ?? ""}`).includes(normalizedKeyword),
    );
  }, [keyword, options]);

  useEffect(() => {
    if (!isOpen) return;

    function updatePosition() {
      const rect = fieldRef.current?.getBoundingClientRect();
      if (!rect) return;

      const viewportGap = 12;
      const menuGap = 4;
      const preferredHeight = 320;
      const spaceBelow = window.innerHeight - rect.bottom - viewportGap;
      const spaceAbove = rect.top - viewportGap;
      const opensUp = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(180, Math.min(preferredHeight, opensUp ? spaceAbove : spaceBelow));

      setMenuPosition({
        left: rect.left,
        maxHeight,
        top: opensUp ? rect.top - maxHeight - menuGap : rect.bottom + menuGap,
        width: rect.width,
      });
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setIsOpen(false);
    }

    updatePosition();
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, values]);

  function toggleMenu() {
    if (disabled) return;
    setIsOpen((current) => {
      if (!current) setKeyword("");
      return !current;
    });
  }

  function toggleValue(value: T) {
    if (values.includes(value)) {
      onChange(values.filter((item) => item !== value));
    } else {
      onChange([...values, value]);
    }
  }

  function removeValue(event: ReactMouseEvent, value: T) {
    event.stopPropagation();
    onChange(values.filter((item) => item !== value));
  }

  function clearValues(event: ReactMouseEvent) {
    event.stopPropagation();
    onChange([]);
  }

  return (
    <div className={`relative ${className}`} ref={rootRef}>
      <div
        aria-controls={isOpen ? listboxId : undefined}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={label}
        aria-disabled={disabled}
        className={`${baseFieldClass} ${disabled ? "pointer-events-none bg-canvas text-muted" : "cursor-pointer"} ${buttonClassName}`}
        onClick={toggleMenu}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsOpen(false);
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggleMenu();
          }
        }}
        ref={fieldRef}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
      >
        <div className="flex max-h-[104px] min-h-7 min-w-0 flex-1 flex-wrap content-start items-center gap-1 overflow-y-auto py-0.5">
          {selectedOptions.length === 0 && <span className="px-1 text-muted">{placeholder}</span>}
          {selectedOptions.map((option) => (
            <span
              className="inline-flex max-w-full items-center gap-1 rounded-md border border-brand-100 bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700"
              key={String(option.value)}
            >
              <TruncatedText className="max-w-[220px]" tooltip={option.label}>{option.label}</TruncatedText>
              <button
                aria-label={`Bỏ ${option.label}`}
                className="shrink-0 rounded text-brand-400 transition hover:bg-brand-100 hover:text-brand-700"
                onClick={(event) => removeValue(event, option.value)}
                type="button"
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>

        <div className="flex h-7 shrink-0 items-center gap-1">
          {values.length > 0 && (
            <button
              aria-label={clearAllLabel}
              className="rounded p-1 text-muted transition hover:bg-canvas hover:text-ink"
              onClick={clearValues}
              type="button"
            >
              <X size={14} />
            </button>
          )}
          <ChevronDown className={`text-muted transition ${isOpen ? "rotate-180" : ""}`} size={16} />
        </div>
      </div>

      {isOpen && createPortal(
        <div
          className="fixed z-[90] overflow-hidden rounded-xl border border-divider bg-white shadow-soft-lg"
          ref={menuRef}
          style={{ left: menuPosition.left, top: menuPosition.top, width: menuPosition.width }}
        >
          <div className="border-b border-divider p-2">
            <div className="flex h-9 items-center gap-2 rounded-lg border border-divider bg-canvas/40 px-2">
              <Search size={15} className="shrink-0 text-muted" />
              <input
                autoFocus
                className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
                onChange={(event) => setKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setIsOpen(false);
                }}
                placeholder={searchPlaceholder}
                value={keyword}
              />
            </div>
          </div>
          <div
            aria-label={label}
            aria-multiselectable="true"
            className="overflow-y-auto p-1"
            id={listboxId}
            role="listbox"
            style={{ maxHeight: menuPosition.maxHeight - 54 }}
          >
            {filteredOptions.map((option) => {
              const isSelected = values.includes(option.value);
              return (
                <button
                  aria-selected={isSelected}
                  className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-canvas ${
                    isSelected ? "bg-brand-50 text-brand-700" : "text-ink"
                  }`}
                  key={String(option.value)}
                  onClick={() => toggleValue(option.value)}
                  role="option"
                  type="button"
                >
                  <span className="min-w-0 flex-1">
                    <TruncatedText className="block font-medium" tooltip={option.label}>{option.label}</TruncatedText>
                    {option.description && (
                      <span className="block whitespace-pre-line break-words text-xs leading-5 text-muted">
                        {option.description}
                      </span>
                    )}
                  </span>
                  {isSelected && <Check size={15} className="shrink-0 text-brand-600" />}
                </button>
              );
            })}

            {filteredOptions.length === 0 && (
              <div className="px-3 py-4 text-center text-sm text-muted">{emptyText}</div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
