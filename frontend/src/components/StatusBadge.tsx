import type { OrderStatus } from "../types/models";
import { ORDER_STATUS_LABELS } from "../types/constants";

export function StatusBadge({ status, compact = false }: { status: OrderStatus; compact?: boolean }) {
  return (
    <span className={`status status-${status.toLowerCase()}${compact ? " status-compact" : ""}`}>
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}
