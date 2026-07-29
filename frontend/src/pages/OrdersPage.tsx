import { X, Trash2, Search, Save, RefreshCw, Plus, Check, Pencil, History, Package, Truck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppModal } from "../components/AppModal";
import { DataState } from "../components/DataState";
import { DatePicker } from "../components/DatePicker";
import { DateRangePicker } from "../components/DateRangePicker";
import { MobileCreateFab } from "../components/MobileCreateFab";
import { NumberInput } from "../components/NumberInput";
import { Pagination } from "../components/Pagination";
import { SearchableSelect, type SearchableSelectOption } from "../components/SearchableSelect";
import { StatusBadge } from "../components/StatusBadge";
import { TruncatedText } from "../components/TruncatedText";
import { catalogService } from "../services/catalogService";
import { inventoryService } from "../services/inventoryService";
import { orderService } from "../services/orderService";
import { shippingService } from "../services/shippingService";
import { availableTransitions, ORDER_STATUS_LABELS, ORDER_TYPE_LABELS } from "../types/constants";
import type { OrderForm } from "../types/forms";
import type { InventoryImportOption, Order, OrderStatus, OrderType, Product, ShippingProvider } from "../types/models";
import { formatDate, todayIsoDate } from "../utils/date";
import { formatMoney, formatNumber } from "../utils/format";
import { firstError, minNumber, positiveNumber, required, runValidation } from "../utils/validation";

const emptyOrder: OrderForm = {
  orderType: "ONLINE",
  customerName: "",
  customerAddress: "",
  customerPhone: "",
  saleDate: todayIsoDate(),
  shippingFee: 0,
  discountAmount: 0,
  note: "",
  items: [
    {
      productId: 0,
      variantName: "",
      importTransactionId: 0,
      quantity: 1,
      unitSalePrice: 0,
      discountAmount: 0,
    },
  ],
  extraCosts: [],
};

type OrderFormItem = OrderForm["items"][number];

function getHistoricalImportLot(item: OrderFormItem): InventoryImportOption | null {
  if (!item.importTransactionId) return null;

  return {
    id: item.importTransactionId,
    productId: item.productId,
    productName: item.productName ?? "",
    variantName: item.variantName,
    importPrice: item.importUnitPrice ?? 0,
    quantity: item.quantity,
    sellableQuantity: item.sellableQuantity ?? 0,
    transactionDate: item.importTransactionDate ?? "",
    batchCode: null,
  };
}

function getSelectedImportLot(
  item: OrderFormItem,
  lots: InventoryImportOption[],
): InventoryImportOption | null {
  return lots.find((lot) => lot.id === item.importTransactionId) ?? getHistoricalImportLot(item);
}

function formatImportLotDetails(
  lot: InventoryImportOption,
  isHistorical = false,
): string {
  return [
    lot.batchCode,
    lot.transactionDate ? formatDate(lot.transactionDate) : null,
    `đơn giá nhập ${formatMoney(lot.importPrice)}`,
    isHistorical ? "đã chọn trong đơn" : null,
    `còn ${formatNumber(lot.sellableQuantity)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function formatImportLotOptionDescription(
  lot: InventoryImportOption,
  isHistorical = false,
): string {
  const lotLine = [
    lot.batchCode,
    lot.transactionDate ? formatDate(lot.transactionDate) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const priceLine = [
    `đơn giá nhập ${formatMoney(lot.importPrice)}`,
    isHistorical ? "đã chọn trong đơn" : null,
    `còn ${formatNumber(lot.sellableQuantity)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return [lotLine, priceLine].filter(Boolean).join("\n");
}

function formatImportLotOption(
  lot: InventoryImportOption,
  isHistorical = false,
): SearchableSelectOption<number> {
  return {
    value: lot.id,
    label: `#${lot.id}`,
    description: formatImportLotOptionDescription(lot, isHistorical),
  };
}

function formatImportLotSelectedLabel(
  lot: InventoryImportOption | null,
  isHistorical = false,
): string | undefined {
  if (!lot) return undefined;
  const details = formatImportLotDetails(lot, isHistorical);
  return details ? `#${lot.id} · ${details}` : `#${lot.id}`;
}

function buildImportLotOptions(
  lots: InventoryImportOption[],
  item: OrderFormItem,
): SearchableSelectOption<number>[] {
  const options = lots.map((lot) => formatImportLotOption(lot));
  const historicalLot = getHistoricalImportLot(item);
  if (!historicalLot || lots.some((lot) => lot.id === historicalLot.id)) return options;

  return [formatImportLotOption(historicalLot, true), ...options];
}

function formatOrderProductsSummary(order: Order): string {
  if (order.items.length === 0) return "-";

  return order.items
    .map((item) => {
      const variant = item.variantName ? ` - ${item.variantName}` : "";
      return `${item.productName}${variant} x${formatNumber(item.quantity)}`;
    })
    .join("; ");
}

function OrderTypeBadge({ orderType }: { orderType: OrderType }) {
  const colorClass = orderType === "ONLINE"
    ? "border-sky-100 bg-sky-50 text-sky-700"
    : "border-amber-100 bg-amber-50 text-amber-700";

  return (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 align-middle text-[10px] font-bold leading-none ${colorClass}`}>
      {ORDER_TYPE_LABELS[orderType]}
    </span>
  );
}

function OrderTransitionIcon({ status }: { status: OrderStatus }) {
  if (status === "PACKAGED") return <Package aria-hidden="true" size={16} />;
  if (status === "SHIPPING") return <Truck aria-hidden="true" size={16} />;
  if (status === "CANCELLED") return <X aria-hidden="true" size={16} />;
  return <Check aria-hidden="true" size={16} />;
}

function OrderTransitionButton({ status, onClick }: { status: OrderStatus; onClick: () => void }) {
  const label = ORDER_STATUS_LABELS[status];

  return (
    <button
      aria-label={label}
      title={label}
      type="button"
      onClick={onClick}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
        status === "CANCELLED"
          ? "text-red-600 hover:bg-red-50"
          : "text-brand-600 hover:bg-brand-50"
      }`}
    >
      <OrderTransitionIcon status={status} />
    </button>
  );
}

function formatHistoryDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatHistoryNote(note: string | null, status: OrderStatus): string {
  if (!note) return `Chuyển trạng thái sang ${ORDER_STATUS_LABELS[status]}`;
  if (/^Cập nhật trạng thái sang [A-Z_]+$/.test(note)) {
    return `Cập nhật trạng thái sang ${ORDER_STATUS_LABELS[status]}`;
  }
  return note;
}

function isGenericStatusHistoryNote(note: string | null): boolean {
  return Boolean(note && /^Cập nhật trạng thái sang [A-Z_]+$/.test(note));
}

function orderHistoryEntries(order: Order) {
  const sorted = [...order.shippingHistory].sort((a, b) => {
    const timeDifference = new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime();
    return timeDifference || b.id - a.id;
  });

  return sorted.filter((history, index) => {
    if (!isGenericStatusHistoryNote(history.note)) return true;

    const changedAt = new Date(history.changedAt).getTime();
    return !sorted.some((candidate, candidateIndex) =>
      candidateIndex !== index &&
      candidate.status === history.status &&
      !isGenericStatusHistoryNote(candidate.note) &&
      Math.abs(new Date(candidate.changedAt).getTime() - changedAt) <= 5000
    );
  });
}

export function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [providers, setProviders] = useState<ShippingProvider[]>([]);
  
  const [form, setForm] = useState<OrderForm>(emptyOrder);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(false);
  
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");
  const [orderTypeFilter, setOrderTypeFilter] = useState<"" | "ONLINE" | "IN_STORE">("");
  const [customerName, setCustomerName] = useState("");
  const [saleDateFrom, setSaleDateFrom] = useState("");
  const [saleDateTo, setSaleDateTo] = useState("");
  const [lotOptions, setLotOptions] = useState<Record<number, InventoryImportOption[]>>({});
  const [shippingOrder, setShippingOrder] = useState<Order | null>(null);
  const [shippingForm, setShippingForm] = useState({
    shippingProviderId: 0,
    shippingProviderName: "",
    shipperName: "",
    shipperPhone: "",
    actualShippingFee: 0,
    additionalCost: 0,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const fieldErrors = useMemo(() => hasSubmitted ? validateOrder() : {}, [form, hasSubmitted]);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  async function load(reset = false) {
    setLoading(true);
    setError(null);
    try {
      const [orderRes, productRes, providerRes] = await Promise.all([
        orderService.list({
          page: reset ? 0 : page,
          size: pageSize,
          customerName: reset ? undefined : customerName || undefined,
          status: reset ? undefined : statusFilter || undefined,
          orderType: reset ? undefined : orderTypeFilter || undefined,
          saleDateFrom: reset ? undefined : saleDateFrom || undefined,
          saleDateTo: reset ? undefined : saleDateTo || undefined,
        }),
        catalogService.products({ page: 0, size: 5000 }),
        shippingService.list({ page: 0, size: 100 }),
      ]);
      setOrders(orderRes.items);
      setTotalElements(orderRes.totalElements);
      setTotalPages(orderRes.totalPages);
      setProducts(productRes.items);
      setProviders(providerRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [page, pageSize, statusFilter, orderTypeFilter]);

  function handlePageSizeChange(size: number) {
    setPageSize(size);
    setPage(0);
  }

  function handleSearchOrders() {
    if (page === 0) void load();
    else setPage(0);
  }

  function handleResetOrders() {
    setCustomerName("");
    setOrderTypeFilter("");
    setStatusFilter("");
    setSaleDateFrom("");
    setSaleDateTo("");
    if (page === 0) void load(true);
    else setPage(0);
  }

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (formError) {
      const timer = setTimeout(() => setFormError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [formError]);

  async function refreshLots(index: number, productId: number, variantName: string) {
    if (!productId || !variantName) return;
    try {
      const options = await inventoryService.importOptions(productId, variantName);
      setLotOptions((prev) => ({ ...prev, [index]: options }));
    } catch (err) {
      console.error("Lỗi lấy lô nhập:", err);
    }
  }

  function updateItem(index: number, partial: Partial<OrderForm["items"][0]>) {
    const next = [...form.items];
    next[index] = { ...next[index], ...partial };
    setForm({ ...form, items: next });
  }

  function validateOrder() {
    let schema: Record<string, any> = {
      customerName: [required(form.customerName, "Tên khách hàng là bắt buộc")],
      saleDate: [required(form.saleDate, "Ngày bán là bắt buộc")],
      shippingFee: [minNumber(form.shippingFee, 0, "Phí ship phải >= 0")],
      discountAmount: [minNumber(form.discountAmount, 0, "Giảm giá phải >= 0")],
    };

    if (form.orderType === "ONLINE") {
      schema.customerAddress = [required(form.customerAddress, "Địa chỉ là bắt buộc với đơn online")];
    }

    if (form.items.length === 0) {
      schema.items = [{ valid: false, message: "Đơn hàng phải có ít nhất 1 sản phẩm" }];
    } else {
      for (let i = 0; i < form.items.length; i++) {
        const item = form.items[i];
        schema[`item_${i}_productId`] = [minNumber(item.productId, 1, "Sản phẩm là bắt buộc")];
        schema[`item_${i}_variantName`] = [required(item.variantName, "Phân loại là bắt buộc")];
        schema[`item_${i}_importTransactionId`] = [minNumber(item.importTransactionId ?? 0, 1, "Lô nhập là bắt buộc")];
        schema[`item_${i}_quantity`] = [positiveNumber(item.quantity, "Số lượng phải > 0")];
        schema[`item_${i}_unitSalePrice`] = [minNumber(item.unitSalePrice, 0, "Giá bán phải >= 0")];
        schema[`item_${i}_discountAmount`] = [minNumber(item.discountAmount, 0, "Giảm giá dòng hàng phải >= 0")];
      }
    }

    return runValidation(schema);
  }

  async function submit() {
    setFormError(null);
    setHasSubmitted(true);
    const validationErrors = validateOrder();
    if (Object.keys(validationErrors).length > 0) {
      return setFormError("Vui lòng kiểm tra lại thông tin đơn hàng");
    }
    setLoading(true);
    try {
      const payload = { ...form, extraCosts: form.extraCosts.filter((cost) => cost.costName.trim()) };
      if (form.id) await orderService.update(payload);
      else await orderService.create(payload);
      setForm(emptyOrder);
      setDetailOrder(null);
      setHasSubmitted(false);
      setIsModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function edit(order: Order, readOnly = false) {
    setIsReadOnly(readOnly);
    setDetailOrder(readOnly ? order : null);
    setFormError(null);
    setHasSubmitted(false);
    setForm({
      id: order.id,
      orderCode: order.orderCode,
      orderType: order.orderType,
      customerName: order.customerName,
      customerAddress: order.customerAddress ?? "",
      customerPhone: order.customerPhone ?? "",
      saleDate: order.saleDate,
      shippingFee: order.shippingFee,
      discountAmount: order.discountAmount,
      note: order.note ?? "",
      items: order.items.map((item) => ({
        productName: item.productName,
        productId: item.productId,
        variantName: item.variantName,
        importTransactionId: item.importTransactionId ?? 0,
        importTransactionDate: item.importTransactionDate ?? null,
        importUnitPrice: item.importUnitPrice ?? null,
        quantity: item.quantity,
        sellableQuantity: item.sellableQuantity ?? 0,
        unitSalePrice: item.unitSalePrice,
        discountAmount: item.discountAmount,
        warrantyMonths: item.warrantyMonths ?? null,
      })),
      extraCosts: order.extraCosts.map((cost) => ({ costName: cost.costName, amount: cost.amount })),
    });
    order.items.forEach((item, index) => {
      void refreshLots(index, item.productId, item.variantName);
    });
    setIsModalOpen(true);
  }

  function openCreateOrderModal() {
    setForm(emptyOrder);
    setDetailOrder(null);
    setIsReadOnly(false);
    setFormError(null);
    setHasSubmitted(false);
    setIsModalOpen(true);
  }

  async function remove(order: Order) {
    if (!window.confirm("Xóa đơn hàng này?")) return;
    try {
      await orderService.delete(order.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function changeStatus(order: Order, status: OrderStatus) {
    if (status === "SHIPPING") {
      setShippingOrder(order);
      setShippingForm({
        shippingProviderId: order.shippingProviderId ?? 0,
        shippingProviderName: order.shippingProviderName ?? "",
        shipperName: order.shipperName ?? "",
        shipperPhone: order.shipperPhone ?? "",
        actualShippingFee: order.shippingFee,
        additionalCost: 0,
      });
      return;
    }
    if (status === "CANCELLED" && !window.confirm("Hủy đơn hàng này?")) return;
    try {
      await orderService.updateStatus(order.id, { status });
      if (status === "CANCELLED" && order.orderType === "IN_STORE" && window.confirm("Hoàn kho cho đơn tại cửa hàng đã hủy?")) {
        await orderService.restoreStock(order.id);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function submitShipping() {
    if (!shippingOrder) return;
    try {
      await orderService.updateStatus(shippingOrder.id, {
        status: "SHIPPING",
        ...shippingForm,
        shippingProviderId: shippingForm.shippingProviderId || null,
      });
      setShippingOrder(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const subTotal = form.items.reduce((sum, item) => sum + Math.max(0, item.quantity * item.unitSalePrice - item.discountAmount), 0);
  const extraTotal = form.extraCosts.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0);
  const initialCost = form.items.reduce((sum, item, index) => {
    const lot = getSelectedImportLot(item, lotOptions[index] ?? []);
    return sum + (lot ? lot.importPrice * item.quantity : 0);
  }, 0);
  const customerPays = subTotal + extraTotal + form.shippingFee - form.discountAmount;
  const projectedProfit = customerPays - initialCost - form.shippingFee - extraTotal;
  const shouldShowActualCostComparison = Boolean(
    isReadOnly &&
      detailOrder &&
      (detailOrder.actualShippingFee != null ||
        detailOrder.additionalCost != null ||
        detailOrder.actualProfit != null),
  );
  const actualCostRows = detailOrder
    ? [
        {
          label: "Phí ship",
          oldLabel: "Dự kiến",
          oldValue: formatMoney(detailOrder.shippingFee),
          newLabel: "Thực tế",
          newValue: detailOrder.actualShippingFee == null ? "-" : formatMoney(detailOrder.actualShippingFee),
        },
        {
          label: "Chi phí phát sinh",
          oldLabel: "Ban đầu",
          oldValue: formatMoney(0),
          newLabel: "Thực tế",
          newValue: detailOrder.additionalCost == null ? "-" : formatMoney(detailOrder.additionalCost),
        },
        {
          label: "Lợi nhuận",
          oldLabel: "Dự kiến",
          oldValue: formatMoney(detailOrder.projectedProfit),
          newLabel: "Thực tế",
          newValue: detailOrder.actualProfit == null ? "-" : formatMoney(detailOrder.actualProfit),
        },
      ]
    : [];
  const orderHistory = detailOrder ? orderHistoryEntries(detailOrder) : [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-ink tracking-tight">Quản lý Đơn hàng</h1>
          <p className="mt-1 text-xs md:text-sm text-muted">Theo dõi vận chuyển, quản lý trạng thái và chỉnh sửa đơn hàng</p>
        </div>
        <button
          onClick={openCreateOrderModal}
          className="hidden h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition-all hover:bg-brand-700 sm:flex sm:w-56"
          type="button"
        >
          <Plus size={16} /> Tạo đơn hàng mới
        </button>
      </div>

      <MobileCreateFab ariaLabel="Tạo đơn hàng mới trên mobile" label="Tạo đơn hàng" onClick={openCreateOrderModal} />

      {/* Error */}
      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">{error}</div>}

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-soft-md p-5 border border-divider">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_max-content] gap-4 mb-4">
          <div className="flex flex-col">
            <label className="text-sm font-medium text-ink/80 mb-1">Tên khách hàng</label>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSearchOrders()} placeholder="Tìm kiếm tên khách hàng..." className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
          </div>
          <div className="flex flex-col">
            <label className="text-sm font-medium text-ink/80 mb-1">Loại đơn hàng</label>
            <select value={orderTypeFilter} onChange={(e) => setOrderTypeFilter(e.target.value as "" | "ONLINE" | "IN_STORE")} className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400">
              <option value="">Tất cả loại</option>
              <option value="ONLINE">Online</option>
              <option value="IN_STORE">Offline</option>
            </select>
          </div>
          <div className="flex flex-col">
            <label className="text-sm font-medium text-ink/80 mb-1">Trạng thái đơn hàng</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as OrderStatus | "")} className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400">
              <option value="">Tất cả trạng thái</option>
              {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <DateRangePicker
            className="lg:col-span-2"
            fromValue={saleDateFrom}
            label="Ngày lên đơn"
            onFromChange={setSaleDateFrom}
            onToChange={setSaleDateTo}
            toValue={saleDateTo}
          />
          <div className="grid grid-cols-[minmax(0,1fr)_48px] gap-3 sm:flex sm:w-max sm:items-end">
            <button aria-label="Tìm kiếm đơn hàng" onClick={handleSearchOrders} className="flex min-w-0 items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-lg font-bold text-sm hover:bg-brand-700 transition-all shadow-md shadow-brand-500/20 whitespace-nowrap sm:px-5 sm:min-w-[112px] sm:shrink-0">
              <Search size={16} /> Tìm kiếm
            </button>
            <button
              aria-label="Làm mới bộ lọc đơn hàng"
              title="Làm mới"
              onClick={handleResetOrders}
              className="flex w-12 items-center justify-center gap-2 px-0 py-2.5 bg-brand-100/40 text-ink/80 rounded-lg font-bold text-sm hover:bg-brand-100 transition-all whitespace-nowrap sm:w-auto sm:px-5 sm:shrink-0"
            >
              <RefreshCw size={16} /> <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>
      </div>

      {/* Danh sách */}
      <DataState loading={loading}>
        <div className="bg-white rounded-xl shadow-soft-md border border-divider overflow-hidden">
          <div className="px-6 py-4 border-b border-divider bg-canvas/60">
            <h3 className="text-lg font-bold text-ink">Danh sách đơn hàng</h3>
          </div>
          {orders.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-muted">
              <span className="text-4xl mb-4">🛒</span>
              <p>Chưa có đơn hàng nào. Hãy tạo một đơn hàng mới để bắt đầu.</p>
            </div>
          ) : (
            <>
            <div className="md:hidden divide-y divide-divider">
              {orders.map((order) => {
                const productSummary = formatOrderProductsSummary(order);

                return (
                <div key={order.id} data-testid="mobile-order-card" className="p-4 space-y-3">
                  <div data-testid="mobile-order-card-header" className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <button aria-label={order.orderCode} onClick={() => edit(order, true)} className="text-left font-bold text-brand-600 hover:text-brand-800 hover:underline transition-colors focus:outline-none break-words">
                        <span>{order.orderCode}</span>
                      </button>
                      <div data-testid="order-meta" className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
                        <span className="text-xs text-muted">{formatDate(order.saleDate)}</span>
                        <span data-testid="order-badges" className="flex shrink-0 items-baseline gap-1">
                          <OrderTypeBadge orderType={order.orderType} />
                          <StatusBadge status={order.status} compact />
                        </span>
                      </div>
                    </div>
                    <div data-testid="mobile-order-action-rail" className="inline-flex shrink-0 flex-nowrap items-center justify-end gap-0.5 rounded-lg border border-divider bg-canvas/60 p-1 shadow-soft-sm">
                      {order.status === "CREATED" && (
                        <button aria-label="Chỉnh sửa đơn hàng" title="Chỉnh sửa đơn hàng" onClick={() => edit(order)} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-brand-600 transition-colors hover:bg-brand-50"><Pencil aria-hidden="true" size={16} /></button>
                      )}
                      {availableTransitions(order.orderType, order.status).map((status) => (
                        <OrderTransitionButton key={status} status={status} onClick={() => void changeStatus(order, status)} />
                      ))}
                      <button aria-label="Xóa đơn hàng" title="Xóa đơn hàng" onClick={() => void remove(order)} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-600 transition-colors hover:bg-red-50"><Trash2 aria-hidden="true" size={16} /></button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div data-testid="mobile-order-customer-row" className="flex min-w-0 items-baseline gap-4">
                      <div className="max-w-[55%] shrink-0 break-words font-medium leading-5 text-ink">{order.customerName}</div>
                      <TruncatedText as="div" clampLines={2} className="min-w-0 flex-1 text-left text-sm leading-5 text-muted" tooltip={order.customerAddress || undefined}>{order.customerAddress || "-"}</TruncatedText>
                    </div>
                    <div className="text-xs text-muted">{order.customerPhone}</div>
                    <div className="flex min-w-0 items-baseline gap-2 text-sm">
                      <span className="shrink-0 text-xs font-bold leading-5 text-ink/70">Sản phẩm</span>
                      <TruncatedText as="div" clampLines={2} className="min-w-0 flex-1 leading-5 text-muted" tooltip={productSummary === "-" ? undefined : productSummary}>{productSummary}</TruncatedText>
                    </div>
                  </div>
                  <div data-testid="mobile-order-card-total-actions" className="text-sm">
                    <div className="grid min-w-0 grid-cols-2 gap-2">
                      <div>
                        <div className="whitespace-nowrap text-[9px] font-bold uppercase leading-3 text-muted">KH thanh toán</div>
                        <div className="mt-0.5 font-bold text-ink">{formatMoney(order.totalAmount)}</div>
                      </div>
                      <div>
                        <div className="whitespace-nowrap text-[9px] font-bold uppercase leading-3 text-muted">Lợi nhuận</div>
                        <div className={`mt-0.5 font-bold ${(order.actualProfit ?? order.projectedProfit) >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                          {formatMoney(order.actualProfit ?? order.projectedProfit)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-[1120px] w-full text-sm">
                <thead className="bg-canvas border-b border-divider">
                  <tr>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Mã đơn</th>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Khách</th>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Địa chỉ</th>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Sản phẩm</th>
                    <th className="px-6 py-3 text-right font-bold text-ink/80 uppercase tracking-wider text-xs whitespace-nowrap">KH thanh toán</th>
                    <th className="px-6 py-3 text-right font-bold text-ink/80 uppercase tracking-wider text-xs">Lợi nhuận</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {orders.map((order) => {
                    const productSummary = formatOrderProductsSummary(order);

                    return (
                    <tr key={order.id} className="hover:bg-canvas transition-colors">
                      <td className="px-6 py-4">
                        <button aria-label={order.orderCode} onClick={() => edit(order, true)} className="text-left font-bold text-brand-600 hover:text-brand-800 hover:underline transition-colors focus:outline-none">
                          <span>{order.orderCode}</span>
                        </button>
                        <div data-testid="order-meta" className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
                          <span className="text-xs text-muted">{formatDate(order.saleDate)}</span>
                          <span data-testid="order-badges" className="flex shrink-0 items-baseline gap-1">
                            <OrderTypeBadge orderType={order.orderType} />
                            <StatusBadge status={order.status} compact />
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-ink">{order.customerName}</div>
                        <div className="text-xs text-muted">{order.customerPhone}</div>
                      </td>
                      <td className="px-6 py-4">
                        <TruncatedText
                          as="div"
                          clampLines={2}
                          className="max-w-[260px] text-sm leading-5 text-muted"
                          tooltip={order.customerAddress || undefined}
                        >
                          {order.customerAddress || "-"}
                        </TruncatedText>
                      </td>
                      <td className="px-6 py-4">
                        <TruncatedText
                          as="div"
                          clampLines={2}
                          className="max-w-[280px] text-sm leading-5 text-muted"
                          tooltip={productSummary === "-" ? undefined : productSummary}
                        >
                          {productSummary}
                        </TruncatedText>
                      </td>
                      <td className="px-6 py-4 text-right font-semibold">{formatMoney(order.totalAmount)}</td>
                      <td
                        className={`px-6 py-4 text-right font-semibold ${(order.actualProfit ?? order.projectedProfit) >= 0 ? "text-emerald-700" : "text-red-600"}`}
                        title={order.actualProfit == null ? "Lợi nhuận dự kiến" : "Lợi nhuận thực tế"}
                      >
                        {formatMoney(order.actualProfit ?? order.projectedProfit)}
                      </td>
                      <td className="w-[136px] px-6 py-4">
                        <div className="ml-auto flex w-fit flex-nowrap items-center justify-end gap-0.5 rounded-lg border border-divider bg-canvas/60 p-1 shadow-soft-sm">
                          {order.status === "CREATED" && (
                            <button aria-label="Chỉnh sửa đơn hàng" title="Chỉnh sửa đơn hàng" onClick={() => edit(order)} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-brand-600 transition-colors hover:bg-brand-50"><Pencil aria-hidden="true" size={16} /></button>
                          )}
                          {availableTransitions(order.orderType, order.status).map((status) => (
                            <OrderTransitionButton key={status} status={status} onClick={() => void changeStatus(order, status)} />
                          ))}
                          <button aria-label="Xóa đơn hàng" title="Xóa đơn hàng" onClick={() => void remove(order)} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-600 transition-colors hover:bg-red-50"><Trash2 aria-hidden="true" size={16} /></button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
          <Pagination
            page={page}
            pageSize={pageSize}
            totalElements={totalElements}
            totalPages={totalPages}
            onChange={setPage}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      </DataState>

      {/* Modal Overlay */}
      {isModalOpen && (
        <AppModal onClose={() => setIsModalOpen(false)} size="wide" bodyClassName="p-0" title={isReadOnly ? `Chi tiết Đơn hàng: ${form.orderCode}` : (form.id ? "Cập nhật Đơn hàng" : "Tạo Đơn hàng mới")}>
            {formError && (
              <div className="mx-5 mt-4 p-3 bg-red-50 text-red-700 border border-red-200 rounded-lg flex justify-between items-center">
                <span className="font-medium text-sm">{formError}</span>
                <button onClick={() => setFormError(null)} className="text-red-500 hover:text-red-700"><X size={16} /></button>
              </div>
            )}
            
            <div className="flex-1 overflow-y-auto p-6 bg-canvas/40">
              <fieldset disabled={isReadOnly} className="space-y-8 border-none m-0 p-0 min-w-0">
                {/* LOẠI ĐƠN HÀNG */}
                <section className="bg-white p-6 rounded-xl border border-divider shadow-soft-sm">
                  <h3 className="text-sm font-bold text-muted uppercase tracking-wider mb-6">Loại đơn hàng</h3>
                  <div className="flex flex-wrap items-center gap-8">
                    <label className="group flex items-center gap-3 cursor-pointer p-3 rounded-xl border border-divider hover:border-brand-200 hover:bg-brand-50/30 transition-all">
                      <input type="radio" name="orderType" value="ONLINE" checked={form.orderType === "ONLINE"} onChange={(e) => setForm({...form, orderType: e.target.value as OrderType})} className="w-5 h-5 text-brand-600 focus:ring-brand-400 border-divider" />
                      <span className="text-sm font-bold text-ink/80 group-hover:text-brand-700 transition-colors">Đơn hàng online (giao hàng)</span>
                    </label>
                    <label className="group flex items-center gap-3 cursor-pointer p-3 rounded-xl border border-divider hover:border-brand-200 hover:bg-brand-50/30 transition-all">
                      <input type="radio" name="orderType" value="IN_STORE" checked={form.orderType === "IN_STORE"} onChange={(e) => setForm({...form, orderType: e.target.value as OrderType})} className="w-5 h-5 text-brand-600 focus:ring-brand-400 border-divider" />
                      <span className="text-sm font-bold text-ink/80 group-hover:text-brand-700 transition-colors">Bán tại cửa hàng (POS)</span>
                    </label>
                  </div>
                </section>

                <section className="bg-white p-6 rounded-xl border border-divider shadow-soft-sm">
                  <h3 className="text-sm font-bold text-muted uppercase tracking-wider mb-6">Thông tin khách hàng</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex flex-col">
                      <label className="text-xs font-semibold text-ink/80 mb-1 required-label">Tên khách hàng</label>
                      <input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="Nhập tên khách hàng" className={`px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 ${fieldErrors.customerName ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                      {fieldErrors.customerName && <div className="text-red-500 text-xs mt-1">{fieldErrors.customerName}</div>}
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs font-semibold text-ink/80 mb-1">Số điện thoại</label>
                      <input value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} placeholder="Nhập số điện thoại" className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs font-semibold text-ink/80 mb-1 required-label">Ngày bán</label>
                      <DatePicker value={form.saleDate} onChange={(val) => setForm({ ...form, saleDate: val })} />
                      {fieldErrors.saleDate && <div className="text-red-500 text-xs mt-1">{fieldErrors.saleDate}</div>}
                    </div>
                    <div className="flex flex-col md:col-span-3">
                      <label className="text-xs font-semibold text-ink/80 mb-1 required-label">Địa chỉ khách hàng</label>
                      <input value={form.customerAddress} onChange={(e) => setForm({ ...form, customerAddress: e.target.value })} placeholder="Nhập địa chỉ giao hàng" className={`px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 ${fieldErrors.customerAddress ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                      {fieldErrors.customerAddress && <div className="text-red-500 text-xs mt-1">{fieldErrors.customerAddress}</div>}
                    </div>
                  </div>
                </section>

                <section className="bg-white p-6 rounded-xl border border-divider shadow-soft-sm">
                  <h3 className="text-sm font-bold text-muted uppercase tracking-wider mb-6">Chi tiết đơn hàng</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex flex-col">
                      <label className="text-xs font-semibold text-ink/80 mb-1">Phí ship dự kiến</label>
                      <NumberInput min={0} value={form.shippingFee} onChange={(val) => setForm({ ...form, shippingFee: val })} className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 ${fieldErrors.shippingFee ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                      {fieldErrors.shippingFee && <div className="text-red-500 text-xs mt-1">{fieldErrors.shippingFee}</div>}
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs font-semibold text-ink/80 mb-1">Giảm giá đơn hàng</label>
                      <NumberInput min={0} value={form.discountAmount} onChange={(val) => setForm({ ...form, discountAmount: val })} className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 ${fieldErrors.discountAmount ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                      {fieldErrors.discountAmount && <div className="text-red-500 text-xs mt-1">{fieldErrors.discountAmount}</div>}
                    </div>
                    <div className="flex flex-col">
                      <label className="text-xs font-semibold text-ink/80 mb-1">Ghi chú</label>
                      <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Ghi chú đơn hàng" className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
                    </div>
                  </div>
                </section>

                {/* SẢN PHẨM */}
                <section className="bg-white p-6 rounded-xl border border-divider shadow-soft-sm">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-sm font-bold text-muted uppercase tracking-wider">Sản phẩm trong đơn</h3>
                    {!isReadOnly && (
                      <button 
                        type="button" 
                        onClick={() => setForm({ ...form, items: [...form.items, { productId: 0, variantName: "", importTransactionId: 0, quantity: 1, unitSalePrice: 0, discountAmount: 0, warrantyMonths: null }] })} 
                        aria-label="Thêm sản phẩm vào đơn hàng"
                        className="flex items-center gap-1 px-2.5 py-1.5 bg-white border border-divider text-brand-600 rounded-lg text-xs font-bold hover:bg-brand-50 hover:border-brand-200 transition-colors whitespace-nowrap sm:px-3"
                      >
                        <Plus size={14} /> <span className="hidden sm:inline">Thêm sản phẩm</span>
                      </button>
                    )}
                  </div>
                  <div className="md:overflow-hidden md:rounded-xl md:border md:border-divider md:bg-white">
                    <div data-testid="mobile-order-item-list" className="md:hidden space-y-3">
                      {form.items.map((item, index) => {
                        const product = productById.get(item.productId);
                        const lots = lotOptions[index] ?? [];
                        const selectedLot = getSelectedImportLot(item, lots);
                        const importLotOptions = buildImportLotOptions(lots, item);
                        const selectedLotLabel = formatImportLotSelectedLabel(
                          selectedLot,
                          Boolean(selectedLot && !lots.some((lot) => lot.id === selectedLot.id)),
                        );
                        const stock = selectedLot ? selectedLot.sellableQuantity : 0;
                        const lineTotal = Math.max(0, item.quantity * item.unitSalePrice - item.discountAmount);
                        return (
                          <div key={index} data-testid="mobile-order-item-card" className="rounded-xl border border-divider bg-canvas/40 p-4 shadow-sm space-y-3">
                            <div className="grid grid-cols-1 gap-3">
                              <div>
                                <label className="text-xs font-semibold text-ink/80 mb-1 block required-label">Sản phẩm</label>
                                <SearchableSelect
                                  buttonClassName={fieldErrors[`item_${index}_productId`] ? "border-red-400 focus:ring-red-500" : ""}
                                  label="Sản phẩm"
                                  onChange={(value) => updateItem(index, { productId: value ?? 0, variantName: "", importTransactionId: 0 })}
                                  options={products.map((p) => ({ value: p.id, label: p.name }))}
                                  placeholder="Chọn SP"
                                  value={item.productId || null}
                                />
                                {fieldErrors[`item_${index}_productId`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_productId`]}</div>}
                              </div>
                              <div>
                                <label className="text-xs font-semibold text-ink/80 mb-1 block required-label">Phân loại</label>
                                <SearchableSelect
                                  buttonClassName={fieldErrors[`item_${index}_variantName`] ? "border-red-400 focus:ring-red-500" : ""}
                                  label="Phân loại"
                                  onChange={(value) => { const nextValue = value ?? ""; updateItem(index, { variantName: nextValue, importTransactionId: 0 }); void refreshLots(index, item.productId, nextValue); }}
                                  options={product?.variants.map((v) => ({ value: v.variantName, label: v.variantName })) ?? []}
                                  placeholder="Chọn loại"
                                  value={item.variantName || null}
                                />
                                {fieldErrors[`item_${index}_variantName`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_variantName`]}</div>}
                              </div>
                              <div>
                                <label className="text-xs font-semibold text-ink/80 mb-1 block required-label">Lô tham chiếu</label>
                                <SearchableSelect
                                  buttonClassName={fieldErrors[`item_${index}_importTransactionId`] ? "border-red-400 focus:ring-red-500" : ""}
                                  label="Lô tham chiếu"
                                  onChange={(value) => updateItem(index, { importTransactionId: value ?? 0 })}
                                  onOpen={() => void refreshLots(index, item.productId, item.variantName)}
                                  options={importLotOptions}
                                  placeholder="Chọn lô (Bắt buộc)"
                                  selectedLabel={selectedLotLabel}
                                  value={item.importTransactionId || null}
                                />
                                {fieldErrors[`item_${index}_importTransactionId`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_importTransactionId`]}</div>}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="text-xs font-semibold text-ink/80 mb-1 block required-label">Số lượng</label>
                                <NumberInput min={0.000001} allowDecimals value={item.quantity} onChange={(val) => updateItem(index, { quantity: val })} className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-400 text-right ${fieldErrors[`item_${index}_quantity`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                                {fieldErrors[`item_${index}_quantity`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_quantity`]}</div>}
                              </div>
                              <div>
                                <label className="text-xs font-semibold text-ink/80 mb-1 block required-label">Đơn giá</label>
                                <NumberInput min={0} value={item.unitSalePrice} onChange={(val) => updateItem(index, { unitSalePrice: val })} className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-400 text-right ${fieldErrors[`item_${index}_unitSalePrice`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                                {fieldErrors[`item_${index}_unitSalePrice`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_unitSalePrice`]}</div>}
                              </div>
                              <div>
                                <label className="text-xs font-semibold text-ink/80 mb-1 block">Giảm giá</label>
                                <NumberInput min={0} value={item.discountAmount} onChange={(val) => updateItem(index, { discountAmount: val })} className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-400 text-right ${fieldErrors[`item_${index}_discountAmount`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                                {fieldErrors[`item_${index}_discountAmount`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_discountAmount`]}</div>}
                              </div>
                              <div>
                                <label className="text-xs font-semibold text-ink/80 mb-1 block">Bảo hành</label>
                                <NumberInput min={0} value={item.warrantyMonths ?? ""} onChange={(val) => updateItem(index, { warrantyMonths: val || null })} placeholder="Tháng" className="w-full px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-400 text-right" />
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-3 pt-2 border-t border-divider text-sm">
                              <div className="text-muted">Tồn lô: <span className="font-semibold text-ink">{formatNumber(stock)}</span></div>
                              <div className="font-bold text-ink">{formatMoney(lineTotal)}</div>
                            </div>
                            {!isReadOnly && (
                              <div className="flex justify-end">
                                <button aria-label="Xóa sản phẩm khỏi đơn" type="button" onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== index) })} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"><Trash2 size={16} /></button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-[800px] w-full text-sm text-left">
                      <thead className="bg-canvas border-b border-divider">
                        <tr>
                          <th className="px-4 py-3 font-semibold text-muted required-label whitespace-nowrap">Sản phẩm</th>
                          <th className="px-4 py-3 font-semibold text-muted required-label whitespace-nowrap">Phân loại</th>
                          <th className="px-4 py-3 font-semibold text-muted required-label whitespace-nowrap">Lô tham chiếu</th>
                          <th className="px-4 py-3 font-semibold text-muted text-center">Tồn lô</th>
                          <th className="px-4 py-3 font-semibold text-muted w-20 required-label whitespace-nowrap">Số lượng</th>
                          <th className="px-4 py-3 font-semibold text-muted w-28 required-label whitespace-nowrap">Đơn giá</th>
                          <th className="px-4 py-3 font-semibold text-muted w-28">Giảm giá</th>
                          <th className="px-4 py-3 font-semibold text-muted w-24">Bảo hành</th>
                          <th className="px-4 py-3 font-semibold text-muted text-right">Tổng</th>
                          {!isReadOnly && <th className="px-4 py-3 font-semibold text-muted text-center w-12">Xóa</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-divider">
                        {form.items.map((item, index) => {
                          const product = productById.get(item.productId);
                          const lots = lotOptions[index] ?? [];
                          const selectedLot = getSelectedImportLot(item, lots);
                          const importLotOptions = buildImportLotOptions(lots, item);
                          const selectedLotLabel = formatImportLotSelectedLabel(
                            selectedLot,
                            Boolean(selectedLot && !lots.some((lot) => lot.id === selectedLot.id)),
                          );
                          const stock = selectedLot ? selectedLot.sellableQuantity : 0;
                          const lineTotal = Math.max(0, item.quantity * item.unitSalePrice - item.discountAmount);
                          return (
                            <tr key={index} className="hover:bg-brand-50/50">
                              <td className="p-2">
                                <SearchableSelect
                                  buttonClassName={`h-8 rounded text-xs focus:ring-1 ${fieldErrors[`item_${index}_productId`] ? "border-red-400 focus:ring-red-500" : ""}`}
                                  label="Sản phẩm"
                                  onChange={(value) => updateItem(index, { productId: value ?? 0, variantName: "", importTransactionId: 0 })}
                                  options={products.map((p) => ({ value: p.id, label: p.name }))}
                                  placeholder="Chọn SP"
                                  value={item.productId || null}
                                />
                                {fieldErrors[`item_${index}_productId`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_productId`]}</div>}
                              </td>
                              <td className="p-2">
                                <SearchableSelect
                                  buttonClassName={`h-8 rounded text-xs focus:ring-1 ${fieldErrors[`item_${index}_variantName`] ? "border-red-400 focus:ring-red-500" : ""}`}
                                  label="Phân loại"
                                  onChange={(value) => { const nextValue = value ?? ""; updateItem(index, { variantName: nextValue, importTransactionId: 0 }); void refreshLots(index, item.productId, nextValue); }}
                                  options={product?.variants.map((v) => ({ value: v.variantName, label: v.variantName })) ?? []}
                                  placeholder="Chọn loại"
                                  value={item.variantName || null}
                                />
                                {fieldErrors[`item_${index}_variantName`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_variantName`]}</div>}
                              </td>
                              <td className="p-2">
                                <SearchableSelect
                                  buttonClassName={`h-8 rounded text-xs focus:ring-1 ${fieldErrors[`item_${index}_importTransactionId`] ? "border-red-400 focus:ring-red-500" : ""}`}
                                  label="Lô tham chiếu"
                                  onChange={(value) => updateItem(index, { importTransactionId: value ?? 0 })}
                                  onOpen={() => void refreshLots(index, item.productId, item.variantName)}
                                  options={importLotOptions}
                                  placeholder="Chọn lô (Bắt buộc)"
                                  selectedLabel={selectedLotLabel}
                                  value={item.importTransactionId || null}
                                />
                                {fieldErrors[`item_${index}_importTransactionId`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_importTransactionId`]}</div>}
                              </td>
                              <td className="p-2 text-center font-medium text-muted">{formatNumber(stock)}</td>
                              <td className="p-2">
                                <NumberInput min={0.000001} allowDecimals value={item.quantity} onChange={(val) => updateItem(index, { quantity: val })} className={`w-full px-2 py-1.5 border rounded text-xs focus:outline-none focus:ring-1 focus:ring-brand-400 text-center ${fieldErrors[`item_${index}_quantity`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                                {fieldErrors[`item_${index}_quantity`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_quantity`]}</div>}
                              </td>
                              <td className="p-2">
                                <NumberInput min={0} value={item.unitSalePrice} onChange={(val) => updateItem(index, { unitSalePrice: val })} className={`w-full px-2 py-1.5 border rounded text-xs focus:outline-none focus:ring-1 focus:ring-brand-400 text-right ${fieldErrors[`item_${index}_unitSalePrice`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                                {fieldErrors[`item_${index}_unitSalePrice`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_unitSalePrice`]}</div>}
                              </td>
                              <td className="p-2">
                                <NumberInput min={0} value={item.discountAmount} onChange={(val) => updateItem(index, { discountAmount: val })} className={`w-full px-2 py-1.5 border rounded text-xs focus:outline-none focus:ring-1 focus:ring-brand-400 text-right ${fieldErrors[`item_${index}_discountAmount`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                                {fieldErrors[`item_${index}_discountAmount`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_discountAmount`]}</div>}
                              </td>
                              <td className="p-2">
                                <NumberInput min={0} value={item.warrantyMonths ?? ""} onChange={(val) => updateItem(index, { warrantyMonths: val || null })} placeholder="Tháng" className="w-full px-2 py-1.5 border border-divider rounded text-xs focus:outline-none focus:ring-1 focus:ring-brand-400 text-center" />
                              </td>
                              <td className="p-2 text-right font-semibold text-ink">{formatMoney(lineTotal)}</td>
                              {!isReadOnly && (
                                <td className="p-2 text-center">
                                  <button aria-label="Xóa sản phẩm khỏi đơn" type="button" onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== index) })} className="p-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors"><Trash2 size={16} /></button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  </div>
                </section>

                <section className="bg-white p-6 rounded-xl border border-divider shadow-soft-sm">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-sm font-bold text-muted uppercase tracking-wider">Chi phí khác</h3>
                    {!isReadOnly && (
                      <button 
                        type="button" 
                        onClick={() => setForm({ ...form, extraCosts: [...form.extraCosts, { costName: "", amount: 0 }] })} 
                        aria-label="Thêm chi phí"
                        className="flex items-center gap-1 px-2.5 py-1.5 bg-white border border-divider text-brand-600 rounded-lg text-xs font-bold hover:bg-brand-50 hover:border-brand-200 transition-colors whitespace-nowrap sm:px-3"
                      >
                        <Plus size={14} /> <span className="hidden sm:inline">Thêm chi phí</span>
                      </button>
                    )}
                  </div>
                  {form.extraCosts.length > 0 && (
                    <div className="md:overflow-hidden md:rounded-xl md:border md:border-divider md:bg-white">
                      <div data-testid="mobile-extra-cost-list" className="md:hidden space-y-3">
                        {form.extraCosts.map((cost, index) => (
                          <div key={index} data-testid="mobile-extra-cost-card" className="rounded-xl border border-divider bg-canvas/40 p-4 shadow-sm space-y-3">
                            <div>
                              <label className="text-xs font-semibold text-ink/80 mb-1 block">Tên chi phí</label>
                              <input placeholder="Tên chi phí" value={cost.costName} onChange={(e) => { const next = [...form.extraCosts]; next[index] = { ...cost, costName: e.target.value }; setForm({ ...form, extraCosts: next }); }} className="w-full px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-400" />
                            </div>
                            <div>
                              <label className="text-xs font-semibold text-ink/80 mb-1 block">Số tiền</label>
                              <NumberInput min={0} value={cost.amount} onChange={(val) => { const next = [...form.extraCosts]; next[index] = { ...cost, amount: val }; setForm({ ...form, extraCosts: next }); }} className="w-full px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-400 text-right" />
                            </div>
                            {!isReadOnly && (
                              <div className="flex justify-end">
                                <button aria-label="Xóa chi phí phát sinh" type="button" onClick={() => setForm({ ...form, extraCosts: form.extraCosts.filter((_, i) => i !== index) })} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"><Trash2 size={16} /></button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="hidden md:block overflow-x-auto">
                      <table className="min-w-[400px] w-full text-sm text-left">
                        <thead className="bg-canvas border-b border-divider">
                          <tr>
                            <th className="px-4 py-3 font-semibold text-muted">Tên chi phí</th>
                            <th className="px-4 py-3 font-semibold text-muted w-48 text-right">Số tiền</th>
                            {!isReadOnly && <th className="px-4 py-3 font-semibold text-muted w-24 text-center">Thao tác</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-divider">
                          {form.extraCosts.map((cost, index) => (
                            <tr key={index}>
                              <td className="p-2">
                                <input placeholder="Tên chi phí" value={cost.costName} onChange={(e) => { const next = [...form.extraCosts]; next[index] = { ...cost, costName: e.target.value }; setForm({ ...form, extraCosts: next }); }} className="w-full px-3 py-1.5 border border-divider rounded text-sm focus:outline-none focus:ring-1 focus:ring-brand-400" />
                              </td>
                              <td className="p-2">
                                <NumberInput min={0} value={cost.amount} onChange={(val) => { const next = [...form.extraCosts]; next[index] = { ...cost, amount: val }; setForm({ ...form, extraCosts: next }); }} className="w-full px-3 py-1.5 border border-divider rounded text-sm focus:outline-none focus:ring-1 focus:ring-brand-400 text-right" />
                              </td>
                              {!isReadOnly && (
                                <td className="p-2 text-center">
                                  <button aria-label="Xóa chi phí phát sinh" type="button" onClick={() => setForm({ ...form, extraCosts: form.extraCosts.filter((_, i) => i !== index) })} className="p-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors"><Trash2 size={16} /></button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                    </div>
                  )}
                </section>

                {/* TỔNG KẾT */}
                <section className="bg-white rounded-xl border border-divider p-6 flex flex-col md:flex-row justify-between gap-6 shadow-sm">
                  <div className="flex-1 space-y-2 text-sm max-w-sm">
                    <div className="flex justify-between text-muted">
                      <span>Phí ban đầu:</span>
                      <span>{formatMoney(initialCost)}</span>
                    </div>
                    <div className="flex justify-between text-muted">
                      <span>Lợi nhuận dự kiến:</span>
                      <span>{formatMoney(projectedProfit)}</span>
                    </div>
                    <div className="mt-4 pt-4">
                      {!isReadOnly && (
                        <button type="button" onClick={() => void submit()} className="flex items-center justify-center gap-2 px-6 py-2.5 bg-brand-600 text-white rounded-lg font-bold text-sm hover:bg-brand-700 transition-all shadow-md shadow-brand-500/20 w-full md:w-auto">
                          <Save size={16} /> {form.id ? "Cập nhật đơn hàng" : "Tạo đơn hàng"}
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex-1 space-y-2 text-sm max-w-sm ml-auto">
                    <div className="flex justify-between text-muted">
                      <span>Tổng tiền hàng:</span>
                      <span className="font-semibold">{formatMoney(subTotal)}</span>
                    </div>
                    <div className="flex justify-between text-muted">
                      <span>Phí ship dự kiến:</span>
                      <span className="font-semibold">{formatMoney(form.shippingFee)}</span>
                    </div>
                    <div className="flex justify-between text-red-500">
                      <span>Tổng giảm giá:</span>
                      <span className="font-semibold">-{formatMoney(form.discountAmount)}</span>
                    </div>
                    <div className="flex justify-between text-muted border-b border-divider pb-2">
                      <span>Chi phí khác:</span>
                      <span className="font-semibold">{formatMoney(extraTotal)}</span>
                    </div>
                    <div className="flex justify-between text-ink pt-2 text-base">
                      <span className="font-bold uppercase">Khách hàng cần thanh toán:</span>
                      <span className="font-bold text-brand-600">{formatMoney(customerPays)}</span>
                    </div>
                  </div>
                </section>

                {shouldShowActualCostComparison && detailOrder && (
                  <section className="bg-white rounded-xl border border-divider p-6 shadow-soft-sm">
                    <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-muted uppercase tracking-wider">Chi phí giao hàng thực tế</h3>
                        <p className="mt-1 text-sm text-muted">
                          So sánh dữ liệu ban đầu và dữ liệu thực tế sau khi bắt đầu giao hàng.
                        </p>
                      </div>
                      <div className="rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700">
                        Khách hàng cần thanh toán không đổi
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      {actualCostRows.map((row) => (
                        <div key={row.label} className="rounded-lg border border-divider bg-canvas/30 p-4">
                          <div className="mb-3 text-sm font-bold text-ink">{row.label}</div>
                          <div className="space-y-2 text-sm">
                            <div className="flex items-center justify-between gap-3 text-muted">
                              <span>{row.oldLabel}</span>
                              <span className="font-semibold text-ink">{row.oldValue}</span>
                            </div>
                            <div className="flex items-center justify-between gap-3 border-t border-divider pt-2">
                              <span className="text-muted">{row.newLabel}</span>
                              <span className="font-bold text-brand-600">{row.newValue}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-col gap-1 border-t border-divider pt-4 text-sm md:flex-row md:items-center md:justify-between">
                      <span className="font-semibold text-ink">Số tiền khách cần thanh toán</span>
                      <span className="font-bold text-brand-600">{formatMoney(detailOrder.totalAmount)}</span>
                    </div>
                  </section>
                )}

                {isReadOnly && detailOrder && (
                  <section className="rounded-xl border border-divider bg-white p-5 shadow-soft-sm sm:p-6">
                    <div className="mb-5 flex items-center gap-2">
                      <History size={18} className="text-brand-600" />
                      <h3 className="text-sm font-bold uppercase tracking-wider text-muted">Lịch sử đơn hàng</h3>
                    </div>

                    {orderHistory.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-divider bg-canvas/30 px-4 py-6 text-center text-sm text-muted">
                        Chưa có lịch sử thay đổi cho đơn hàng này.
                      </div>
                    ) : (
                      <div>
                        {orderHistory.map((history, index) => (
                          <div key={history.id} data-testid="order-history-item" className="relative flex gap-3 sm:gap-4">
                            <div className="flex w-3 shrink-0 flex-col items-center pt-1.5">
                              <span className="h-2.5 w-2.5 rounded-full border-2 border-brand-500 bg-white" />
                              {index < orderHistory.length - 1 && <span className="mt-1 w-px flex-1 bg-divider" />}
                            </div>
                            <div className="min-w-0 flex-1 pb-5 last:pb-0">
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <StatusBadge status={history.status} />
                                <time className="text-xs font-medium text-muted" dateTime={history.changedAt}>
                                  {formatHistoryDateTime(history.changedAt)}
                                </time>
                              </div>
                              <p className="mt-2 text-sm leading-6 text-ink/80">
                                {formatHistoryNote(history.note, history.status)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </fieldset>
            </div>
        </AppModal>
      )}

      {/* Shipping Dialog */}
      {shippingOrder && (
        <AppModal onClose={() => setShippingOrder(null)} size="md" bodyClassName="p-0" title={`Bắt đầu giao hàng: ${shippingOrder.orderCode}`}>
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col">
                  <label className="text-sm font-medium text-ink/80 mb-2">Provider lưu</label>
                  <SearchableSelect
                    clearLabel="Nhập tay"
                    label="Provider lưu"
                    onChange={(value) => {
                      const providerId = value ?? 0;
                      const provider = providers.find((item) => item.id === providerId);
                      setShippingForm({
                        ...shippingForm,
                        shippingProviderId: providerId,
                        shippingProviderName: provider ? "" : shippingForm.shippingProviderName,
                        shipperName: provider?.shippers[0]?.shipperName ?? shippingForm.shipperName,
                        shipperPhone: provider?.shippers[0]?.shipperPhone ?? shippingForm.shipperPhone,
                      });
                    }}
                    options={providers.map((provider) => ({
                      value: provider.id,
                      label: provider.providerName,
                      description: provider.shippers.map((shipper) => shipper.shipperName).filter(Boolean).join(", ") || undefined,
                    }))}
                    placeholder="Nhập tay"
                    value={shippingForm.shippingProviderId || null}
                  />
                </div>
                <div className="flex flex-col">
                  <label className="text-sm font-medium text-ink/80 mb-2">Provider nhập tay</label>
                  <input value={shippingForm.shippingProviderName} onChange={(e) => setShippingForm({ ...shippingForm, shippingProviderName: e.target.value })} className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
                <div className="flex flex-col">
                  <label className="text-sm font-medium text-ink/80 mb-2">Shipper</label>
                  <input value={shippingForm.shipperName} onChange={(e) => setShippingForm({ ...shippingForm, shipperName: e.target.value })} className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
                <div className="flex flex-col">
                  <label className="text-sm font-medium text-ink/80 mb-2">SĐT shipper</label>
                  <input value={shippingForm.shipperPhone} onChange={(e) => setShippingForm({ ...shippingForm, shipperPhone: e.target.value })} className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
                <div className="flex flex-col">
                  <label className="text-sm font-medium text-ink/80 mb-2">Phí ship thực tế</label>
                  <NumberInput min={0} value={shippingForm.actualShippingFee} onChange={(val) => setShippingForm({ ...shippingForm, actualShippingFee: val })} className="w-full px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
                <div className="flex flex-col">
                  <label className="text-sm font-medium text-ink/80 mb-2">Chi phí phát sinh</label>
                  <NumberInput min={0} value={shippingForm.additionalCost} onChange={(val) => setShippingForm({ ...shippingForm, additionalCost: val })} className="w-full px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
              </div>
              <div className="flex gap-3 pt-6 mt-2 border-t border-divider">
                <button onClick={() => void submitShipping()} className="flex items-center justify-center gap-2 px-6 py-2.5 bg-brand-600 text-white rounded-lg font-bold text-sm hover:bg-brand-700 transition-all shadow-md shadow-brand-500/20">
                  <Check size={16} /> Xác nhận giao hàng
                </button>
                <button onClick={() => setShippingOrder(null)} className="px-6 py-2 bg-brand-100/40 text-ink/80 rounded-lg font-bold text-sm hover:bg-brand-100 transition-all">Hủy</button>
              </div>
            </div>
        </AppModal>
      )}
    </div>
  );
}
