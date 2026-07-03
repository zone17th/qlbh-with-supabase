import { Plus } from "lucide-react";

type MobileCreateFabProps = {
  ariaLabel: string;
  label: string;
  onClick: () => void;
};

export function MobileCreateFab({ ariaLabel, label, onClick }: MobileCreateFabProps) {
  return (
    <button
      aria-label={ariaLabel}
      className="mobile-create-fab fixed bottom-28 right-4 z-40 inline-flex h-14 items-center justify-center rounded-full bg-brand-600 px-5 text-sm font-bold text-white shadow-soft-lg shadow-brand-500/30 transition hover:bg-brand-700 sm:hidden"
      onClick={onClick}
      type="button"
    >
      <Plus size={22} />
      <span className="mobile-create-fab__label">{label}</span>
    </button>
  );
}
