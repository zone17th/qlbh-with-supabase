import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TruncatedText } from "./TruncatedText";

export type SearchableSelectValue = number | string | null;

export type SearchableSelectOption<T extends SearchableSelectValue = number | string> = {
  value: T;
  label: string;
  description?: string;
};

type Props<T extends SearchableSelectValue = number | string> = {
  buttonClassName?: string;
  className?: string;
  clearLabel?: string;
  disabled?: boolean;
  emptyText?: string;
  onOpen?: () => void;
  label: string;
  onChange: (value: T | null) => void;
  options: SearchableSelectOption<Exclude<T, null>>[];
  placeholder: string;
  searchPlaceholder?: string;
  selectedLabel?: string;
  value: T | null | undefined;
};

const baseButtonClass =
  "flex h-[38px] w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-divider bg-white px-3 py-2 text-left text-sm outline-none transition focus:ring-2 focus:ring-brand-400 disabled:bg-canvas disabled:text-muted";

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function SearchableSelect<T extends SearchableSelectValue = number | string>({
  buttonClassName = "",
  className = "",
  clearLabel,
  disabled = false,
  emptyText = "Không có kết quả phù hợp",
  label,
  onChange,
  options,
  onOpen,
  placeholder,
  searchPlaceholder = "Tìm kiếm...",
  selectedLabel,
  value,
}: Props<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0, width: 0, maxHeight: 256 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const selected = options.find((option) => option.value === value);
  const selectedText = selectedLabel ?? selected?.label;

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
      const rect = buttonRef.current?.getBoundingClientRect();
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
  }, [isOpen]);

  function openSelect() {
    if (disabled) return;
    setIsOpen(true);
    setKeyword("");
    onOpen?.();
  }

  function selectOption(nextValue: T | null) {
    onChange(nextValue);
    setIsOpen(false);
    setKeyword("");
  }

  return (
    <div className={`relative ${className}`} ref={rootRef}>
      <button
        aria-controls={isOpen ? listboxId : undefined}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={label}
        className={`${baseButtonClass} ${buttonClassName}`}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openSelect())}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsOpen(false);
        }}
        role="combobox"
        ref={buttonRef}
        type="button"
      >
        <TruncatedText className={selectedText ? "text-ink" : "text-muted"} tooltip={selectedText ?? placeholder}>
          {selectedText ?? placeholder}
        </TruncatedText>
        <ChevronDown className={`shrink-0 text-muted transition ${isOpen ? "rotate-180" : ""}`} size={16} />
      </button>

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
            className="overflow-y-auto p-1"
            id={listboxId}
            role="listbox"
            style={{ maxHeight: menuPosition.maxHeight - 54 }}
          >
            {clearLabel && (
              <button
                aria-selected={value == null || value === ""}
                className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-muted transition hover:bg-canvas"
                onClick={() => selectOption(null)}
                role="option"
                type="button"
              >
                <TruncatedText tooltip={clearLabel}>{clearLabel}</TruncatedText>
                {(value == null || value === "") && <Check size={15} className="shrink-0 text-brand-600" />}
              </button>
            )}

            {filteredOptions.map((option) => {
              const isSelected = option.value === value;
              return (
                <button
                  aria-selected={isSelected}
                  className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-canvas ${
                    isSelected ? "bg-brand-50 text-brand-700" : "text-ink"
                  }`}
                  key={String(option.value)}
                  onClick={() => selectOption(option.value as T)}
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
