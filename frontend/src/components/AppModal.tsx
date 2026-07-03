import { X } from "lucide-react";
import type { ReactNode } from "react";

type AppModalSize = "md" | "lg" | "xl" | "wide";

const sizeClasses: Record<AppModalSize, string> = {
  md: "max-w-2xl",
  lg: "max-w-3xl",
  xl: "max-w-4xl",
  wide: "max-w-[90vw]",
};

export function AppModal({
  bodyClassName = "p-5 sm:p-6",
  children,
  icon,
  onClose,
  size = "lg",
  subtitle,
  title,
}: {
  bodyClassName?: string;
  children: ReactNode;
  icon?: ReactNode;
  onClose: () => void;
  size?: AppModalSize;
  subtitle?: ReactNode;
  title: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 px-3 py-4 sm:items-center sm:px-6 sm:py-6">
      <div className={`max-h-[calc(100vh-2rem)] w-full overflow-hidden rounded-2xl border border-divider bg-white shadow-soft-lg ${sizeClasses[size]}`} role="dialog" aria-modal="true">
        <div className="flex items-start justify-between gap-4 border-b border-divider p-5 sm:p-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {icon && <span className="text-brand-500">{icon}</span>}
              <h2 className="text-xl font-bold text-ink">{title}</h2>
            </div>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          <button className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-canvas hover:text-ink" onClick={onClose} type="button" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className={`max-h-[calc(100vh-9rem)] overflow-y-auto ${bodyClassName}`}>{children}</div>
      </div>
    </div>
  );
}
