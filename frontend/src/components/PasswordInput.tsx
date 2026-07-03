import { Eye, EyeOff } from "lucide-react";
import { type ChangeEvent, type InputHTMLAttributes, useId, useState } from "react";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  inputClassName?: string;
  label: string;
};

export function PasswordInput({
  id,
  inputClassName = "h-10 w-full rounded-lg border border-divider px-3 pr-10 text-sm outline-none transition focus:ring-2 focus:ring-brand-400 disabled:bg-canvas disabled:text-muted",
  label,
  onChange,
  value,
  ...inputProps
}: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="block text-sm font-medium text-ink/80">
      <label htmlFor={inputId}>{label}</label>
      <div className="relative mt-1">
        <input
          {...inputProps}
          className={inputClassName}
          id={inputId}
          onChange={onChange as ((event: ChangeEvent<HTMLInputElement>) => void) | undefined}
          type={isVisible ? "text" : "password"}
          value={value}
        />
        <button
          aria-label={isVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-canvas hover:text-ink"
          onClick={() => setIsVisible((current) => !current)}
          type="button"
        >
          {isVisible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}
