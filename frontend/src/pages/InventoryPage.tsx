import { Activity, AlertTriangle, Box, Pencil, Plus, RefreshCw, Save, Search, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { AppModal } from "../components/AppModal";
import { DataState } from "../components/DataState";
import { DatePicker } from "../components/DatePicker";
import { DateRangePicker } from "../components/DateRangePicker";
import { MobileCreateFab } from "../components/MobileCreateFab";
import { NumberInput } from "../components/NumberInput";
import { Pagination } from "../components/Pagination";
import { SearchableMultiSelect } from "../components/SearchableMultiSelect";
import { SearchableSelect } from "../components/SearchableSelect";
import { TruncatedText } from "../components/TruncatedText";
import { ApiError } from "../services/api";
import { catalogService } from "../services/catalogService";
import { inventoryService } from "../services/inventoryService";
import { hasPermission } from "../shared/auth/permissions";
import { useAuth } from "../shared/auth/useAuth";
import type { InventoryImportOption, InventorySummary, InventoryTransaction, Product } from "../types/models";
import type { InventoryExportForm, InventoryImportForm, InventoryImportUpdateForm } from "../types/forms";
import { formatDate, todayIsoDate } from "../utils/date";
import { formatMoney, formatNumber } from "../utils/format";
import { firstError, minNumber, positiveNumber, required, runValidation } from "../utils/validation";

const emptyImport: InventoryImportForm = {
  productId: 0,
  importDate: todayIsoDate(),
  note: "",
  invoiceFile: "",
  items: [{ variantName: "", importPrice: 0, quantity: 1 }],
};

const emptyExport: InventoryExportForm = {
  productId: 0,
  transactionDate: todayIsoDate(),
  note: "",
  items: [{ variantName: "", importTransactionId: 0, quantity: 1 }],
};

const emptyImportUpdate: InventoryImportUpdateForm = {
  importPrice: 0,
  invoiceFile: "",
  note: "",
  quantity: 1,
  transactionDate: todayIsoDate(),
  updateLinkedOrdersCost: false,
};

function InventoryTypeBadge({ type }: { type: InventoryTransaction["type"] }) {
  const isImport = type === "IMPORT";

  return (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold leading-none ${isImport ? "border-green-100 bg-green-50 text-green-700" : "border-orange-100 bg-orange-50 text-orange-700"}`}>
      {isImport ? "Nhập" : "Xuất"}
    </span>
  );
}

function InventoryVariantBadge({ variantName }: { variantName?: string | null }) {
  if (!variantName) return <span className="text-muted">-</span>;

  return <span className="inline-flex shrink-0 rounded border border-brand-100 bg-brand-50 px-2 py-0.5 text-sm text-brand-700">{variantName}</span>;
}

function InventorySourceBadge({ source }: { source: InventoryTransaction["source"] }) {
  const sourceConfig = source === "ORDER"
    ? { label: "Đơn hàng", className: "border-blue-100 bg-blue-50 text-blue-700" }
    : source === "ORDER_CANCEL"
      ? { label: "Hoàn kho", className: "border-amber-100 bg-amber-50 text-amber-700" }
      : source === "MANUAL"
        ? { label: "Thủ công", className: "border-divider bg-canvas text-muted" }
        : { label: "Khác", className: "border-divider bg-canvas text-muted" };

  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-1 text-sm font-semibold leading-tight ${sourceConfig.className}`}>
      {sourceConfig.label}
    </span>
  );
}

type InventoryModal = "IMPORT" | "EXPORT" | null;
type LinkedOrderPriceConflict = {
  orders: string[];
  payload: InventoryImportUpdateForm;
};

const IMPORT_PRICE_LINKED_ORDERS_CODE = "IMPORT_PRICE_LINKED_ORDERS";

function isLinkedOrderPriceConflict(caught: unknown): caught is ApiError & { orders?: string[] } {
  return (caught as { code?: string } | null)?.code === IMPORT_PRICE_LINKED_ORDERS_CODE;
}

export function InventoryPage() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<"IMPORT" | "EXPORT">("IMPORT");
  const [dataTab, setDataTab] = useState<"SUMMARY" | "TRANSACTIONS">("SUMMARY");
  const [products, setProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState<InventorySummary[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [summaryPage, setSummaryPage] = useState(0);
  const [summaryPageSize, setSummaryPageSize] = useState(20);
  const [summaryTotalElements, setSummaryTotalElements] = useState(0);
  const [summaryTotalPages, setSummaryTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [transactionPageSize, setTransactionPageSize] = useState(20);
  const [transactionTotalElements, setTransactionTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  // Summary Filters
  const [sumProductIds, setSumProductIds] = useState<number[]>([]);
  const [sumVariantName, setSumVariantName] = useState("");
  const [sumHasStock, setSumHasStock] = useState(false);
  const [sumHasAvailable, setSumHasAvailable] = useState(false);

  // Transaction Filters
  const [txType, setTxType] = useState("");
  const [txProductIds, setTxProductIds] = useState<number[]>([]);
  const [txVariantName, setTxVariantName] = useState("");
  const [txDateFrom, setTxDateFrom] = useState("");
  const [txDateTo, setTxDateTo] = useState("");

  const [importForm, setImportForm] = useState<InventoryImportForm>(emptyImport);
  const [exportForm, setExportForm] = useState<InventoryExportForm>(emptyExport);
  const [lotOptions, setLotOptions] = useState<Record<string, InventoryImportOption[]>>({});
  const [loading, setLoading] = useState(false); // For import/export forms
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [txLoading, setTxLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSubmittedImport, setHasSubmittedImport] = useState(false);
  const [hasSubmittedExport, setHasSubmittedExport] = useState(false);
  const [inventoryModal, setInventoryModal] = useState<InventoryModal>(null);
  const [editingTransaction, setEditingTransaction] = useState<InventoryTransaction | null>(null);
  const [editForm, setEditForm] = useState<InventoryImportUpdateForm>(emptyImportUpdate);
  const [priceConflict, setPriceConflict] = useState<LinkedOrderPriceConflict | null>(null);
  const [cascadeConfirm, setCascadeConfirm] = useState<LinkedOrderPriceConflict | null>(null);
  const [cascadeCostChecked, setCascadeCostChecked] = useState(false);
  const canUpdateInventory = hasPermission(profile, "inventory", "update");

  function validateImport() {
    let schema: Record<string, any> = {
      productId: [minNumber(importForm.productId, 1, "Sản phẩm là bắt buộc")],
    };
    if (importForm.items.length === 0) {
      schema.items = [{ valid: false, message: "Phải có ít nhất 1 phân loại" }];
    } else {
      for (let i = 0; i < importForm.items.length; i++) {
        const item = importForm.items[i];
        schema[`item_${i}_variantName`] = [required(item.variantName, "Phân loại là bắt buộc")];
      schema[`item_${i}_importPrice`] = [minNumber(item.importPrice, 0, "Đơn giá nhập >= 0")];
        schema[`item_${i}_quantity`] = [positiveNumber(item.quantity, "Số lượng > 0")];
      }
    }
    return runValidation(schema);
  }

  function validateExport() {
    let schema: Record<string, any> = {
      productId: [minNumber(exportForm.productId, 1, "Sản phẩm là bắt buộc")],
    };
    if (exportForm.items.length === 0) {
      schema.items = [{ valid: false, message: "Phải có ít nhất 1 phân loại" }];
    } else {
      for (let i = 0; i < exportForm.items.length; i++) {
        const item = exportForm.items[i];
        schema[`item_${i}_variantName`] = [required(item.variantName, "Phân loại là bắt buộc")];
        schema[`item_${i}_importTransactionId`] = [minNumber(item.importTransactionId, 1, "Lô nhập là bắt buộc")];
        schema[`item_${i}_quantity`] = [positiveNumber(item.quantity, "Số lượng > 0")];
      }
    }
    return runValidation(schema);
  }

  const fieldErrors = useMemo(() => {
    if (tab === "IMPORT" && hasSubmittedImport) return validateImport();
    if (tab === "EXPORT" && hasSubmittedExport) return validateExport();
    return {};
  }, [tab, hasSubmittedImport, hasSubmittedExport, importForm, exportForm]);

  const selectedImportProduct = useMemo(() => products.find((item) => item.id === importForm.productId), [products, importForm.productId]);
  const selectedExportProduct = useMemo(() => products.find((item) => item.id === exportForm.productId), [products, exportForm.productId]);

  async function loadProducts() {
    try {
      const result = await catalogService.products({ page: 0, size: 500 });
      setProducts(result.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function loadSummary(reset = false) {
    setSummaryLoading(true);
    try {
      const result = await inventoryService.summary({
        page: reset ? 0 : summaryPage,
        size: summaryPageSize,
        productIds: reset || sumProductIds.length === 0 ? undefined : sumProductIds.join(","),
        variantName: reset ? undefined : sumVariantName || undefined,
        hasRemainingStock: reset ? undefined : sumHasStock || undefined,
        hasAvailable: reset ? undefined : sumHasAvailable || undefined,
      });
      setSummary(result.items);
      setSummaryTotalElements(result.totalElements);
      setSummaryTotalPages(result.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSummaryLoading(false);
    }
  }

  async function loadTransactions(reset = false) {
    setTxLoading(true);
    try {
      const result = await inventoryService.transactions({
        page: reset ? 0 : page,
        size: transactionPageSize,
        type: reset ? undefined : txType || undefined,
        productIds: reset || txProductIds.length === 0 ? undefined : txProductIds.join(","),
        variantName: reset ? undefined : txVariantName || undefined,
        dateFrom: reset ? undefined : txDateFrom || undefined,
        dateTo: reset ? undefined : txDateTo || undefined,
      });
      setTransactions(result.items);
      setTransactionTotalElements(result.totalElements);
      setTotalPages(result.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTxLoading(false);
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  useEffect(() => {
    void loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryPage, summaryPageSize]);

  useEffect(() => {
    void loadTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, transactionPageSize]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  async function loadLotOptions(index: number, variantName: string) {
    if (!exportForm.productId || !variantName) return;
    try {
      const options = await inventoryService.importOptions(exportForm.productId, variantName);
      setLotOptions((current) => ({ ...current, [`${index}:${variantName}`]: options }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function submitImport() {
    setHasSubmittedImport(true);
    const validationErrors = validateImport();
    if (Object.keys(validationErrors).length > 0) {
      setError("Vui lòng kiểm tra lại thông tin nhập kho");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await inventoryService.importStock(importForm);
      setImportForm(emptyImport);
      setHasSubmittedImport(false);
      setInventoryModal(null);
      if (summaryPage === 0) void loadSummary(); else setSummaryPage(0);
      if (page === 0) void loadTransactions(); else setPage(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function submitExport() {
    setHasSubmittedExport(true);
    const validationErrors = validateExport();
    if (Object.keys(validationErrors).length > 0) {
      setError("Vui lòng kiểm tra lại thông tin xuất kho");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await inventoryService.exportStock(exportForm);
      setExportForm(emptyExport);
      setHasSubmittedExport(false);
      setInventoryModal(null);
      if (summaryPage === 0) void loadSummary(); else setSummaryPage(0);
      if (page === 0) void loadTransactions(); else setPage(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function removeTransaction(id: number) {
    if (!window.confirm("Xóa giao dịch kho này?")) return;
    try {
      await inventoryService.deleteTransaction(id);
      if (summaryPage === 0) void loadSummary(); else setSummaryPage(0);
      if (page === 0) void loadTransactions(); else setPage(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleSearchSummary() {
    if (summaryPage === 0) void loadSummary();
    else setSummaryPage(0);
  }

  function handleSummaryPageSizeChange(size: number) {
    setSummaryPageSize(size);
    setSummaryPage(0);
  }

  function handleResetSummary() {
    setSumProductIds([]);
    setSumVariantName("");
    setSumHasStock(false);
    setSumHasAvailable(false);
    setError(null);
    if (summaryPage === 0) void loadSummary(true);
    else setSummaryPage(0);
  }

  function handleSearchTx() {
    if (page === 0) void loadTransactions();
    else setPage(0);
  }

  function handleTransactionPageSizeChange(size: number) {
    setTransactionPageSize(size);
    setPage(0);
  }

  function handleResetTx() {
    setTxType("");
    setTxProductIds([]);
    setTxVariantName("");
    setTxDateFrom("");
    setTxDateTo("");
    setError(null);
    if (page === 0) void loadTransactions(true);
    else setPage(0);
  }

  function openInventoryModal() {
    setHasSubmittedImport(false);
    setHasSubmittedExport(false);
    setError(null);
    setInventoryModal(tab);
  }

  function closeInventoryModal() {
    setInventoryModal(null);
    setHasSubmittedImport(false);
    setHasSubmittedExport(false);
  }

  function canEditImportTransaction(tx: InventoryTransaction) {
    return canUpdateInventory && tx.type === "IMPORT" && tx.source === "MANUAL";
  }

  function openEditTransaction(tx: InventoryTransaction) {
    setEditingTransaction(tx);
    setEditForm({
      importPrice: tx.importPrice ?? 0,
      invoiceFile: tx.invoiceFile ?? "",
      note: tx.note ?? "",
      quantity: tx.quantity,
      transactionDate: tx.transactionDate,
      updateLinkedOrdersCost: false,
    });
    setPriceConflict(null);
    setCascadeConfirm(null);
    setCascadeCostChecked(false);
    setError(null);
  }

  function closeEditTransaction() {
    setEditingTransaction(null);
    setEditForm(emptyImportUpdate);
    setPriceConflict(null);
    setCascadeConfirm(null);
    setCascadeCostChecked(false);
  }

  async function saveImportUpdate(
    updateLinkedOrdersCost = false,
    payload: InventoryImportUpdateForm = editForm,
  ) {
    if (!editingTransaction) return;
    setLoading(true);
    setError(null);
    try {
      await inventoryService.updateTransaction(editingTransaction.id, {
        ...payload,
        updateLinkedOrdersCost,
      });
      closeEditTransaction();
      if (summaryPage === 0) void loadSummary(); else setSummaryPage(0);
      if (page === 0) void loadTransactions(); else setPage(0);
    } catch (caught) {
      if (!updateLinkedOrdersCost && isLinkedOrderPriceConflict(caught)) {
        setPriceConflict({
          orders: caught.orders?.length ? caught.orders : [],
          payload,
        });
        setCascadeCostChecked(false);
        return;
      }
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }

  async function submitImportUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveImportUpdate(false, editForm);
  }

  function continuePriceConflict() {
    if (!priceConflict || !cascadeCostChecked) return;
    setCascadeConfirm(priceConflict);
    setPriceConflict(null);
  }

  async function confirmCascadeCostUpdate() {
    if (!cascadeConfirm) return;
    await saveImportUpdate(true, cascadeConfirm.payload);
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-ink tracking-tight">Quản lý Kho</h1>
          <p className="mt-1 text-xs md:text-sm text-muted">Quản lý nhập, xuất kho, theo dõi tồn kho và lịch sử giao dịch</p>
        </div>
        <div className="relative hidden sm:block">
          <button
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 sm:w-56"
            onClick={openInventoryModal}
            type="button"
          >
            <Plus size={18} />
            Tạo giao dịch kho
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">{error}</div>
      )}

      <MobileCreateFab ariaLabel="Tạo giao dịch kho trên mobile" label="Nhập/xuất kho" onClick={openInventoryModal} />

      {/* TOP SECTION: Form with Tabs */}
      {inventoryModal && (
      <AppModal onClose={closeInventoryModal} size="xl" bodyClassName="p-0" title={tab === "IMPORT" ? "Nhập kho" : "Xuất kho"} subtitle="Tạo giao dịch kho thủ công">
        <div className="flex p-1.5 bg-brand-100/30 m-4 rounded-xl border border-divider/50">
          <button
            aria-label="Nhập kho"
            aria-selected={tab === "IMPORT"}
            role="tab"
            type="button"
            onClick={() => { setTab("IMPORT"); setHasSubmittedImport(false); setHasSubmittedExport(false); }}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-bold rounded-lg transition-all focus:outline-none ${tab === "IMPORT" ? "bg-white shadow-soft-sm text-brand-600" : "text-muted hover:text-ink/80"
              }`}
          >
            <span className="text-lg">📥</span> Nhập kho
          </button>
          <button
            aria-label="Xuất kho"
            aria-selected={tab === "EXPORT"}
            role="tab"
            type="button"
            onClick={() => { setTab("EXPORT"); setHasSubmittedImport(false); setHasSubmittedExport(false); }}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-bold rounded-lg transition-all focus:outline-none ${tab === "EXPORT" ? "bg-white shadow-soft-sm text-brand-600" : "text-muted hover:text-ink/80"
              }`}
          >
            <span className="text-lg">📤</span> Xuất kho
          </button>
        </div>

        <div className="p-6 pt-2">
          {tab === "IMPORT" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="flex flex-col md:col-span-1">
                  <label className="text-sm font-medium text-ink/80 mb-1 required-label">Sản phẩm</label>
                  <SearchableSelect
                    buttonClassName={fieldErrors.productId ? "border-red-400 focus:ring-red-500" : ""}
                    label="Sản phẩm"
                    onChange={(value) => setImportForm({ ...importForm, productId: value ?? 0, items: [{ ...importForm.items[0], variantName: "" }] })}
                    options={products.map((p) => ({ value: p.id, label: p.name }))}
                    placeholder="Chọn sản phẩm"
                    value={importForm.productId || null}
                  />
                  {fieldErrors.productId && <div className="text-red-500 text-xs mt-1">{fieldErrors.productId}</div>}
                </div>
                <div className="flex flex-col md:col-span-1">
                  <label className="text-sm font-medium text-ink/80 mb-1">Ngày nhập</label>
                  <DatePicker value={importForm.importDate} onChange={(val) => setImportForm({ ...importForm, importDate: val })} />
                </div>
                <div className="flex flex-col md:col-span-1">
                  <label className="text-sm font-medium text-ink/80 mb-1">File hóa đơn</label>
                  <input placeholder="File hóa đơn" value={importForm.invoiceFile} onChange={(e) => setImportForm({ ...importForm, invoiceFile: e.target.value })} className="flex-1 px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
                <div className="flex flex-col md:col-span-1">
                  <label className="text-sm font-medium text-ink/80 mb-1">Ghi chú thêm</label>
                  <input placeholder="Ghi chú thêm" value={importForm.note} onChange={(e) => setImportForm({ ...importForm, note: e.target.value })} className="flex-1 px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
              </div>
              <div className="space-y-2 bg-canvas p-4 rounded-xl border border-divider/50">
                <label className="text-sm font-medium text-ink/80 block mb-2 required-label">Danh sách phân loại nhập</label>
                <div className="overflow-x-auto pb-2">
                  <div className="min-w-[550px] space-y-2">
                    {importForm.items.length > 0 && (
                      <div className="flex gap-2 items-center px-1 mb-1">
                        <div className="flex-1 min-w-[200px] text-xs font-semibold text-muted uppercase tracking-wider required-label">Phân loại</div>
                        <div className="w-32 text-xs font-semibold text-muted uppercase tracking-wider required-label">Đơn giá nhập</div>
                        <div className="w-32 text-xs font-semibold text-muted uppercase tracking-wider required-label">Số lượng</div>
                        <div className="w-[34px]"></div>
                      </div>
                    )}
                    {fieldErrors.items && <div className="text-red-500 text-sm mb-2">{fieldErrors.items}</div>}
                    {importForm.items.map((item, index) => (
                      <div key={index} className="flex flex-col gap-1 mb-2">
                        <div className="flex flex-nowrap gap-2 items-start">
                          <div className="flex-1 min-w-[200px]">
                            <SearchableSelect
                              buttonClassName={fieldErrors[`item_${index}_variantName`] ? "border-red-400 focus:ring-red-500" : ""}
                              label="Phân loại"
                              onChange={(value) => {
                                const next = [...importForm.items];
                                next[index] = { ...item, variantName: value ?? "" };
                                setImportForm({ ...importForm, items: next });
                              }}
                              options={selectedImportProduct?.variants.map((v) => ({ value: v.variantName, label: v.variantName })) ?? []}
                              placeholder="Phân loại"
                              value={item.variantName || null}
                            />
                            {fieldErrors[`item_${index}_variantName`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_variantName`]}</div>}
                          </div>
                          <div className="w-32 shrink-0">
                            <NumberInput min={0} placeholder="Đơn giá nhập" value={item.importPrice} onChange={(val) => { const next = [...importForm.items]; next[index] = { ...item, importPrice: val }; setImportForm({ ...importForm, items: next }); }} className={`w-full px-3 py-2 border rounded-lg text-sm h-[38px] ${fieldErrors[`item_${index}_importPrice`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                            {fieldErrors[`item_${index}_importPrice`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_importPrice`]}</div>}
                          </div>
                          <div className="w-32 shrink-0">
                            <NumberInput min={0.000001} allowDecimals placeholder="Số lượng" value={item.quantity} onChange={(val) => { const next = [...importForm.items]; next[index] = { ...item, quantity: val }; setImportForm({ ...importForm, items: next }); }} className={`w-full px-3 py-2 border rounded-lg text-sm h-[38px] ${fieldErrors[`item_${index}_quantity`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                            {fieldErrors[`item_${index}_quantity`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_quantity`]}</div>}
                          </div>
                          <button className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-200 shrink-0 mt-0.5" onClick={() => setImportForm({ ...importForm, items: importForm.items.filter((_, i) => i !== index) })}><Trash2 size={16} /></button>
                        </div>
                      </div>
                    ))}
                    <button aria-label="Thêm phân loại nhập kho" onClick={() => setImportForm({ ...importForm, items: [...importForm.items, { variantName: "", importPrice: 0, quantity: 1 }] })} className="mt-2 inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-divider text-brand-600 rounded-lg text-xs font-bold hover:bg-brand-50 hover:border-brand-200 transition-colors whitespace-nowrap sm:px-3">
                      <Plus size={14} /> <span className="hidden sm:inline">Thêm phân loại</span>
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_48px] gap-3 pt-2 sm:flex">
                <button onClick={() => void submitImport()} className="flex min-w-0 items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-lg font-bold text-sm hover:bg-brand-700 transition-all shadow-md shadow-brand-500/20 whitespace-nowrap sm:px-5">
                  <Save size={16} /> Nhập kho
                </button>
                <button aria-label="Làm mới biểu mẫu nhập kho" title="Làm mới" onClick={() => { setImportForm(emptyImport); setHasSubmittedImport(false); setError(null); }} className="flex w-12 items-center justify-center gap-2 px-0 py-2.5 bg-brand-100/40 text-ink/80 rounded-lg font-bold text-sm hover:bg-brand-100 transition-all sm:w-auto sm:px-5">
                  <RefreshCw size={16} /> <span className="hidden sm:inline">Làm mới</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="flex flex-col md:col-span-1">
                  <label className="text-sm font-medium text-ink/80 mb-1 required-label">Sản phẩm</label>
                  <SearchableSelect
                    buttonClassName={fieldErrors.productId ? "border-red-400 focus:ring-red-500" : ""}
                    label="Sản phẩm"
                    onChange={(value) => setExportForm({ ...exportForm, productId: value ?? 0, items: [{ variantName: "", importTransactionId: 0, quantity: 1 }] })}
                    options={products.map((p) => ({ value: p.id, label: p.name }))}
                    placeholder="Chọn sản phẩm"
                    value={exportForm.productId || null}
                  />
                  {fieldErrors.productId && <div className="text-red-500 text-xs mt-1">{fieldErrors.productId}</div>}
                </div>
                <div className="flex flex-col md:col-span-1">
                  <label className="text-sm font-medium text-ink/80 mb-1">Ngày xuất</label>
                  <DatePicker value={exportForm.transactionDate} onChange={(val) => setExportForm({ ...exportForm, transactionDate: val })} />
                </div>
                <div className="flex flex-col md:col-span-2">
                  <label className="text-sm font-medium text-ink/80 mb-1">Ghi chú</label>
                  <input placeholder="Ghi chú xuất kho" value={exportForm.note} onChange={(e) => setExportForm({ ...exportForm, note: e.target.value })} className="px-3 py-2 border border-divider rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 h-[38px]" />
                </div>
              </div>
              <div className="space-y-2 bg-canvas p-4 rounded-xl border border-divider/50">
                <label className="text-sm font-medium text-ink/80 block mb-2 required-label">Danh sách phân loại xuất</label>
                <div className="overflow-x-auto pb-2">
                  <div className="min-w-[650px] space-y-2">
                    {exportForm.items.length > 0 && (
                      <div className="flex gap-2 items-center px-1 mb-1">
                        <div className="flex-1 min-w-[200px] text-xs font-semibold text-muted uppercase tracking-wider required-label">Phân loại</div>
                        <div className="flex-1 min-w-[200px] text-xs font-semibold text-muted uppercase tracking-wider required-label">Lô nhập</div>
                        <div className="w-32 text-xs font-semibold text-muted uppercase tracking-wider required-label">Số lượng</div>
                        <div className="w-[34px]"></div>
                      </div>
                    )}
                    {fieldErrors.items && <div className="text-red-500 text-sm mb-2">{fieldErrors.items}</div>}
                    {exportForm.items.map((item, index) => {
                      const options = lotOptions[`${index}:${item.variantName}`] ?? [];
                      return (
                        <div key={index} className="flex flex-col gap-1 mb-2">
                          <div className="flex flex-nowrap gap-2 items-start">
                            <div className="flex-1 min-w-[200px]">
                              <SearchableSelect
                                buttonClassName={fieldErrors[`item_${index}_variantName`] ? "border-red-400 focus:ring-red-500" : ""}
                                label="Phân loại"
                                onChange={(value) => {
                                  const nextValue = value ?? "";
                                  const next = [...exportForm.items];
                                  next[index] = { ...item, variantName: nextValue, importTransactionId: 0 };
                                  setExportForm({ ...exportForm, items: next });
                                  void loadLotOptions(index, nextValue);
                                }}
                                options={selectedExportProduct?.variants.map((v) => ({ value: v.variantName, label: v.variantName })) ?? []}
                                placeholder="Phân loại"
                                value={item.variantName || null}
                              />
                              {fieldErrors[`item_${index}_variantName`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_variantName`]}</div>}
                            </div>
                            <div className="flex-1 min-w-[200px]">
                              <SearchableSelect
                                buttonClassName={fieldErrors[`item_${index}_importTransactionId`] ? "border-red-400 focus:ring-red-500" : ""}
                                label="Lô nhập"
                                onChange={(value) => { const next = [...exportForm.items]; next[index] = { ...item, importTransactionId: value ?? 0 }; setExportForm({ ...exportForm, items: next }); }}
                                onOpen={() => void loadLotOptions(index, item.variantName)}
                                options={options.map((o) => ({ value: o.id, label: `#${o.id}`, description: `${o.batchCode || "No batch"} · còn ${formatNumber(o.sellableQuantity)}` }))}
                                placeholder="Chọn lô"
                                value={item.importTransactionId || null}
                              />
                              {fieldErrors[`item_${index}_importTransactionId`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_importTransactionId`]}</div>}
                            </div>
                            <div className="w-32 shrink-0">
                              <NumberInput min={0.000001} allowDecimals placeholder="Số lượng" value={item.quantity} onChange={(val) => { const next = [...exportForm.items]; next[index] = { ...item, quantity: val }; setExportForm({ ...exportForm, items: next }); }} className={`w-full px-3 py-2 border rounded-lg text-sm h-[38px] ${fieldErrors[`item_${index}_quantity`] ? "border-red-400 focus:ring-red-500" : "border-divider"}`} />
                              {fieldErrors[`item_${index}_quantity`] && <div className="text-red-500 text-[10px] mt-1">{fieldErrors[`item_${index}_quantity`]}</div>}
                            </div>
                            <button className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-200 shrink-0 mt-0.5" onClick={() => setExportForm({ ...exportForm, items: exportForm.items.filter((_, i) => i !== index) })}><Trash2 size={16} /></button>
                          </div>
                        </div>
                      );
                    })}
                    <button aria-label="Thêm phân loại xuất kho" onClick={() => setExportForm({ ...exportForm, items: [...exportForm.items, { variantName: "", importTransactionId: 0, quantity: 1 }] })} className="mt-2 inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-divider text-brand-600 rounded-lg text-xs font-bold hover:bg-brand-50 hover:border-brand-200 transition-colors whitespace-nowrap sm:px-3">
                      <Plus size={14} /> <span className="hidden sm:inline">Thêm phân loại</span>
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_48px] gap-3 pt-2 sm:flex">
                <button onClick={() => void submitExport()} className="flex min-w-0 items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-lg font-bold text-sm hover:bg-brand-700 transition-all shadow-md shadow-brand-500/20 whitespace-nowrap sm:px-5">
                  <Save size={16} /> Xuất kho
                </button>
                <button aria-label="Làm mới biểu mẫu xuất kho" title="Làm mới" onClick={() => { setExportForm(emptyExport); setHasSubmittedExport(false); setError(null); }} className="flex w-12 items-center justify-center gap-2 px-0 py-2.5 bg-brand-100/40 text-ink/80 rounded-lg font-bold text-sm hover:bg-brand-100 transition-all sm:w-auto sm:px-5">
                  <RefreshCw size={16} /> <span className="hidden sm:inline">Làm mới</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </AppModal>
      )}

      {editingTransaction && (
        <AppModal
          icon={<Pencil size={18} />}
          onClose={closeEditTransaction}
          size="lg"
          title="Chỉnh sửa lô nhập"
          subtitle={`Lô #${editingTransaction.id} - chỉ chỉnh sửa giao dịch nhập kho thủ công`}
        >
          <form className="space-y-5" onSubmit={submitImportUpdate}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium text-ink/80">
                Sản phẩm
                <input
                  className="mt-1 h-10 w-full rounded-lg border border-divider bg-canvas px-3 text-sm text-muted outline-none"
                  disabled
                  value={editingTransaction.productName}
                />
              </label>
              <label className="block text-sm font-medium text-ink/80">
                Phân loại
                <input
                  className="mt-1 h-10 w-full rounded-lg border border-divider bg-canvas px-3 text-sm text-muted outline-none"
                  disabled
                  value={editingTransaction.variantName ?? "-"}
                />
              </label>
              <label className="block text-sm font-medium text-ink/80">
                Ngày nhập
                <DatePicker
                  className="mt-1"
                  onChange={(transactionDate) => setEditForm({ ...editForm, transactionDate })}
                  value={editForm.transactionDate}
                />
              </label>
              <label className="block text-sm font-medium text-ink/80">
                File hóa đơn
                <input
                  className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                  onChange={(event) => setEditForm({ ...editForm, invoiceFile: event.target.value })}
                  value={editForm.invoiceFile}
                />
              </label>
              <label className="block text-sm font-medium text-ink/80">
                Đơn giá nhập
                <NumberInput
                  className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                  min={0}
                  onChange={(importPrice) => setEditForm({ ...editForm, importPrice })}
                  value={editForm.importPrice}
                />
              </label>
              <label className="block text-sm font-medium text-ink/80">
                Số lượng
                <NumberInput
                  allowDecimals
                  className="mt-1 h-10 w-full rounded-lg border border-divider px-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                  min={0.000001}
                  onChange={(quantity) => setEditForm({ ...editForm, quantity })}
                  value={editForm.quantity}
                />
              </label>
              <label className="block text-sm font-medium text-ink/80 md:col-span-2">
                Ghi chú
                <textarea
                  className="mt-1 min-h-24 w-full rounded-lg border border-divider px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-brand-400"
                  onChange={(event) => setEditForm({ ...editForm, note: event.target.value })}
                  value={editForm.note}
                />
              </label>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-100/40 px-5 text-sm font-bold text-ink/80 transition hover:bg-brand-100" onClick={closeEditTransaction} type="button">
                Hủy
              </button>
              <button className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-bold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={loading} type="submit">
                <Save size={18} />
                Lưu lô nhập
              </button>
            </div>
          </form>
        </AppModal>
      )}

      {priceConflict && (
        <AppModal
          icon={<AlertTriangle size={18} />}
          onClose={() => setPriceConflict(null)}
          size="md"
          title="Lô nhập đã dùng trong đơn hàng"
        >
          <div className="space-y-4">
            <p className="text-sm leading-6 text-ink/80">
              Lô nhập này đã được dùng trong đơn {priceConflict.orders.length ? priceConflict.orders.join(", ") : "liên quan"}.
              Bạn cần xóa hoặc cập nhật đơn liên quan trước khi sửa đơn giá, hoặc chọn cập nhật cả giá vốn trên đơn hàng.
            </p>
            <label className="flex min-h-11 items-start gap-3 rounded-xl border border-divider bg-canvas/50 px-3 py-3 text-sm text-ink/80">
              <input
                checked={cascadeCostChecked}
                className="mt-0.5 h-4 w-4 accent-brand-600"
                onChange={(event) => setCascadeCostChecked(event.target.checked)}
                type="checkbox"
              />
              <span>Cập nhật cả giá vốn trên đơn hàng liên quan</span>
            </label>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-100/40 px-5 text-sm font-bold text-ink/80 transition hover:bg-brand-100" onClick={() => setPriceConflict(null)} type="button">
                Hủy
              </button>
              <button className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-600 px-5 text-sm font-bold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={!cascadeCostChecked} onClick={continuePriceConflict} type="button">
                Tiếp tục
              </button>
            </div>
          </div>
        </AppModal>
      )}

      {cascadeConfirm && (
        <AppModal
          icon={<AlertTriangle size={18} />}
          onClose={() => setCascadeConfirm(null)}
          size="md"
          title="Xác nhận cập nhật giá vốn"
        >
          <div className="space-y-4">
            <p className="text-sm leading-6 text-ink/80">
              Thao tác này sẽ cập nhật giá vốn của các đơn hàng liên quan và tính lại lợi nhuận. Không nên dùng nếu đây là dữ liệu đã chốt.
            </p>
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
              Đơn bị ảnh hưởng: {cascadeConfirm.orders.length ? cascadeConfirm.orders.join(", ") : "các đơn liên quan"}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-100/40 px-5 text-sm font-bold text-ink/80 transition hover:bg-brand-100" onClick={() => setCascadeConfirm(null)} type="button">
                Hủy
              </button>
              <button className="inline-flex h-11 items-center justify-center rounded-lg bg-red-600 px-5 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={loading} onClick={() => void confirmCascadeCostUpdate()} type="button">
                Xác nhận cập nhật
              </button>
            </div>
          </div>
        </AppModal>
      )}

      <div data-testid="inventory-data-card" className="bg-white rounded-2xl border border-divider overflow-hidden shadow-soft-md">
        <div className="p-2 bg-brand-100/30 border-b border-divider">
          <div className="flex rounded-xl border border-divider/50 bg-brand-100/30 p-1.5">
            <button
              aria-selected={dataTab === "SUMMARY"}
              className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-bold transition-all ${
                dataTab === "SUMMARY" ? "bg-white text-brand-600 shadow-soft-sm" : "text-muted hover:text-ink/80"
              }`}
              onClick={() => setDataTab("SUMMARY")}
              role="tab"
              type="button"
            >
              Tổng hợp tồn kho
            </button>
            <button
              aria-selected={dataTab === "TRANSACTIONS"}
              className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-bold transition-all ${
                dataTab === "TRANSACTIONS" ? "bg-white text-brand-600 shadow-soft-sm" : "text-muted hover:text-ink/80"
              }`}
              onClick={() => setDataTab("TRANSACTIONS")}
              role="tab"
              type="button"
            >
              Lịch sử giao dịch kho
            </button>
          </div>
        </div>

        {/* INVENTORY SUMMARY SECTION */}
        {dataTab === "SUMMARY" && (
        <>
        <h3 className="sr-only">Tổng hợp tồn kho</h3>
        <div className="p-4 bg-canvas/60 border-b border-divider grid grid-cols-1 gap-4 md:flex md:flex-wrap md:items-end">
          <div className="flex flex-col flex-1 min-w-[200px]">
            <label className="text-sm font-semibold text-muted mb-1">Sản phẩm</label>
            <SearchableMultiSelect
              clearAllLabel="Xóa tất cả sản phẩm"
              label="Sản phẩm"
              onChange={setSumProductIds}
              options={products.map((p) => ({ value: p.id, label: p.name }))}
              placeholder="Tất cả sản phẩm"
              values={sumProductIds}
            />
          </div>
          {/* <div className="flex flex-col flex-1 min-w-[200px]">
              <label className="text-sm font-semibold text-muted mb-1">Phân loại</label>
              <input type="text" placeholder="Tất cả phân loại" value={sumVariantName} onChange={(e) => setSumVariantName(e.target.value)} className="px-3 py-2 border border-divider rounded-lg text-sm focus:ring-2 focus:ring-brand-400 focus:outline-none bg-white" />
            </div> */}
          <div className="flex items-center gap-4 flex-1 min-w-[200px] h-[38px]">
            <label className="flex items-center gap-2 text-sm text-ink/80 cursor-pointer">
              <input type="checkbox" checked={sumHasStock} onChange={(e) => setSumHasStock(e.target.checked)} className="w-4 h-4 text-brand-600 rounded border-divider focus:ring-brand-400" />
              Còn tồn kho
            </label>
            <label className="flex items-center gap-2 text-sm text-ink/80 cursor-pointer">
              <input type="checkbox" checked={sumHasAvailable} onChange={(e) => setSumHasAvailable(e.target.checked)} className="w-4 h-4 text-brand-600 rounded border-divider focus:ring-brand-400" />
              Còn khả dụng
            </label>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_48px] gap-2 w-full sm:w-auto sm:flex">
            <button aria-label="Tìm kiếm tồn kho" onClick={handleSearchSummary} className="flex min-w-0 items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-lg font-bold text-sm hover:bg-brand-700 transition-all shadow-md shadow-brand-500/20 whitespace-nowrap sm:px-5">
              <Search size={16} /> Tìm kiếm
            </button>
            <button aria-label="Làm mới bộ lọc tồn kho" title="Làm mới" onClick={handleResetSummary} className="flex w-12 items-center justify-center gap-2 px-0 py-2.5 bg-brand-100/40 text-ink/80 rounded-lg font-bold text-sm hover:bg-brand-100 transition-all whitespace-nowrap sm:w-auto sm:px-5">
              <RefreshCw size={16} /> <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>
        <DataState loading={summaryLoading}>
          <div>
            {summary.length === 0 ? (
              <div className="p-8 text-center text-muted flex flex-col items-center justify-center">
                <Box size={48} className="text-disabled mb-4" />
                <p>Chưa có dữ liệu tồn kho đáp ứng điều kiện tìm kiếm.</p>
              </div>
            ) : (
              <>
                <div data-testid="inventory-summary-mobile" className="md:hidden divide-y divide-divider">
                  {summary.map((item) => (
                    <div data-testid={`inventory-summary-mobile-card-${item.productId}`} key={`${item.productId}-${item.variantName}`} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-baseline gap-2">
                            <div className="min-w-0 font-bold text-ink break-words">{item.productName}</div>
                            <InventoryVariantBadge variantName={item.variantName} />
                          </div>
                        </div>
                        <div className="flex shrink-0 items-baseline gap-2">
                          <div className="whitespace-nowrap text-[11px] font-semibold uppercase leading-5 tracking-wider text-muted">Khả dụng</div>
                          <div className="break-words font-bold leading-5 text-emerald-600">{formatNumber(item.availableAfterPending)}</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Đơn giá nhập TB</div><div className="min-w-0 break-words font-medium leading-5 text-ink">{formatMoney(item.averageImportPrice)}</div></div>
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Tồn hiện tại</div><div className="min-w-0 break-words font-medium leading-5 text-ink">{formatNumber(item.currentStock)}</div></div>
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Tổng nhập</div><div className="min-w-0 break-words font-semibold leading-5 text-brand-600">{formatNumber(item.totalImported)}</div></div>
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Tổng xuất</div><div className="min-w-0 break-words font-semibold leading-5 text-orange-600">{formatNumber(item.totalExported)}</div></div>
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Chờ giao</div><div className="min-w-0 break-words leading-5 text-ink">{formatNumber(item.pendingOrderQuantity)}</div></div>
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Đã giao</div><div className="min-w-0 break-words leading-5 text-ink">{formatNumber(item.shippedOrderQuantity)}</div></div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-canvas border-b border-divider">
                  <tr>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Sản phẩm</th>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Phân loại</th>
                    <th className="px-6 py-3 text-right font-bold text-ink/80 uppercase tracking-wider text-xs">Đơn giá nhập TB</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Tổng nhập</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Tổng xuất</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Tồn hiện tại</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Chờ giao</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Đã giao</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Khả dụng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {summary.map((item) => (
                    <tr key={`${item.productId}-${item.variantName}`} className="hover:bg-canvas transition-colors">
                      <td className="px-6 py-4 font-medium text-ink">{item.productName}</td>
                      <td className="px-6 py-4"><span className="px-2 py-0.5 bg-brand-50 text-brand-700 rounded text-xs border border-brand-100">{item.variantName}</span></td>
                      <td className="px-6 py-4 text-right font-medium text-muted">{formatMoney(item.averageImportPrice)}</td>
                      <td className="px-6 py-4 text-center font-medium text-brand-600">{formatNumber(item.totalImported)}</td>
                      <td className="px-6 py-4 text-center font-medium text-orange-600">{formatNumber(item.totalExported)}</td>
                      <td className="px-6 py-4 text-center font-medium text-ink">{formatNumber(item.currentStock)}</td>
                      <td className="px-6 py-4 text-center text-muted">{formatNumber(item.pendingOrderQuantity)}</td>
                      <td className="px-6 py-4 text-center text-muted">{formatNumber(item.shippedOrderQuantity)}</td>
                      <td className="px-6 py-4 text-center font-semibold text-emerald-600">{formatNumber(item.availableAfterPending)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
                </div>
              </>
            )}
            {summary.length > 0 && (
              <Pagination
                page={summaryPage}
                pageSize={summaryPageSize}
                totalElements={summaryTotalElements}
                totalPages={summaryTotalPages}
                onChange={setSummaryPage}
                onPageSizeChange={handleSummaryPageSizeChange}
              />
            )}
          </div>
        </DataState>
        </>
      )}

      {/* TRANSACTIONS SECTION */}
      {dataTab === "TRANSACTIONS" && (
      <>
        <h3 className="sr-only">Lịch sử giao dịch kho</h3>
        <div data-testid="inventory-transaction-filters" className="mb-4 p-4 bg-canvas/60 border-b border-divider grid grid-cols-1 gap-4 md:flex md:flex-wrap md:items-end">
          <div className="flex flex-col flex-1 min-w-[150px]">
            <label className="text-sm font-semibold text-muted mb-1">Loại giao dịch</label>
            <select value={txType} onChange={(e) => setTxType(e.target.value)} className="px-3 py-2 border border-divider rounded-lg text-sm focus:ring-2 focus:ring-brand-400 focus:outline-none bg-white">
              <option value="">Tất cả loại</option>
              <option value="IMPORT">Nhập kho</option>
              <option value="EXPORT">Xuất kho</option>
            </select>
          </div>
          <div className="flex flex-col flex-1 min-w-[150px]">
            <label className="text-sm font-semibold text-muted mb-1">Sản phẩm</label>
            <SearchableMultiSelect
              clearAllLabel="Xóa tất cả sản phẩm"
              label="Sản phẩm"
              onChange={setTxProductIds}
              options={products.map((p) => ({ value: p.id, label: p.name }))}
              placeholder="Tất cả sản phẩm"
              values={txProductIds}
            />
          </div>
          {/* <div className="flex flex-col flex-1 min-w-[150px]">
              <label className="text-sm font-semibold text-muted mb-1">Phân loại</label>
              <input type="text" placeholder="Tất cả phân loại" value={txVariantName} onChange={(e) => setTxVariantName(e.target.value)} className="px-3 py-2 border border-divider rounded-lg text-sm focus:ring-2 focus:ring-brand-400 focus:outline-none bg-white" />
            </div> */}
          <DateRangePicker
            className="min-w-[260px] flex-1 xl:w-[420px] xl:flex-none"
            fromValue={txDateFrom}
            label="Ngày giao dịch"
            onFromChange={setTxDateFrom}
            onToChange={setTxDateTo}
            toValue={txDateTo}
          />
          <div className="grid grid-cols-[minmax(0,1fr)_48px] gap-2 w-full sm:w-auto sm:flex">
            <button aria-label="Tìm kiếm giao dịch kho" onClick={handleSearchTx} className="flex min-w-0 items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-lg font-bold text-sm hover:bg-brand-700 transition-all shadow-md shadow-brand-500/20 whitespace-nowrap sm:px-5">
              <Search size={16} /> Tìm kiếm
            </button>
            <button aria-label="Làm mới bộ lọc giao dịch kho" title="Làm mới" onClick={handleResetTx} className="flex w-12 items-center justify-center gap-2 px-0 py-2.5 bg-brand-100/40 text-ink/80 rounded-lg font-bold text-sm hover:bg-brand-100 transition-all whitespace-nowrap sm:w-auto sm:px-5">
              <RefreshCw size={16} /> <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>
        <DataState loading={txLoading}>
          <div>
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-muted flex flex-col items-center justify-center">
                <Activity size={48} className="text-disabled mb-4" />
                <p>Không có lịch sử giao dịch kho nào.</p>
              </div>
            ) : (
              <>
                <div data-testid="inventory-transactions-mobile" className="md:hidden divide-y divide-divider">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="p-4 space-y-3">
                      <div data-testid={`inventory-transaction-mobile-header-${tx.id}`} className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-baseline gap-2">
                            <div className="min-w-0 font-bold text-ink break-words">{tx.productName}</div>
                            {tx.variantName && <InventoryVariantBadge variantName={tx.variantName} />}
                            <InventorySourceBadge source={tx.source} />
                          </div>
                          <div className="mt-1 inline-flex items-baseline gap-2">
                            <div className="whitespace-nowrap text-xs font-semibold text-muted">#{tx.id} · {formatDate(tx.transactionDate)}</div>
                            <InventoryTypeBadge type={tx.type} />
                          </div>
                        </div>
                        <div className="flex shrink-0 justify-end gap-2">
                          {canEditImportTransaction(tx) && (
                            <button aria-label="Chỉnh sửa lô nhập kho" onClick={() => openEditTransaction(tx)} className="p-2 bg-brand-50 text-brand-600 rounded-lg hover:bg-brand-100 transition-colors" type="button"><Pencil size={16} /></button>
                          )}
                          <button aria-label="Xóa giao dịch kho" onClick={() => void removeTransaction(tx.id)} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"><Trash2 size={16} /></button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Số lượng</div><div className="min-w-0 break-words font-semibold leading-5 text-ink">{formatNumber(tx.quantity)}</div></div>
                        <div className="flex min-w-0 items-baseline gap-2"><div className="shrink-0 text-xs leading-5 text-muted">Đơn giá nhập</div><div className="min-w-0 break-words font-medium leading-5 text-ink">{tx.importPrice != null ? formatMoney(tx.importPrice) : "-"}</div></div>
                      </div>
                      <div className="text-sm">
                        <div className="text-xs text-muted">Ghi chú</div>
                        <div className="text-ink break-words">{tx.note || "-"}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-canvas border-b border-divider">
                  <tr>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Sản phẩm</th>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Phân loại</th>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Nguồn</th>
                    <th className="px-6 py-3 text-right font-bold text-ink/80 uppercase tracking-wider text-xs">Đơn giá nhập</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Số lượng</th>
                    <th className="px-6 py-3 text-left font-bold text-ink/80 uppercase tracking-wider text-xs">Ghi chú</th>
                    <th className="px-6 py-3 text-center font-bold text-ink/80 uppercase tracking-wider text-xs">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-canvas transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-medium text-ink break-words">{tx.productName}</div>
                        <div className="mt-1 inline-flex items-baseline gap-2">
                          <div className="whitespace-nowrap text-xs font-semibold text-muted">#{tx.id} · {formatDate(tx.transactionDate)}</div>
                          <InventoryTypeBadge type={tx.type} />
                        </div>
                      </td>
                      <td className="px-6 py-4"><InventoryVariantBadge variantName={tx.variantName} /></td>
                      <td className="px-6 py-4"><InventorySourceBadge source={tx.source} /></td>
                      <td className="px-6 py-4 text-right text-muted">{tx.importPrice != null ? formatMoney(tx.importPrice) : "-"}</td>
                      <td className="px-6 py-4 text-center font-semibold">{formatNumber(tx.quantity)}</td>
                      <TruncatedText as="td" className="px-6 py-4 text-muted max-w-[200px]" tooltip={tx.note || undefined}>{tx.note || "-"}</TruncatedText>
                      <td className="w-[112px] px-6 py-4 text-center">
                        <div className="flex min-w-[72px] justify-end gap-2">
                          {canEditImportTransaction(tx) && (
                            <button aria-label="Chỉnh sửa lô nhập kho" onClick={() => openEditTransaction(tx)} className="p-1.5 bg-brand-50 text-brand-600 rounded hover:bg-brand-100 transition-colors" type="button"><Pencil size={16} /></button>
                          )}
                          <button aria-label="Xóa giao dịch kho" onClick={() => void removeTransaction(tx.id)} className="p-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
                </div>
              </>
            )}
            {transactions.length > 0 && (
              <Pagination
                page={page}
                pageSize={transactionPageSize}
                totalElements={transactionTotalElements}
                totalPages={totalPages}
                onChange={setPage}
                onPageSizeChange={handleTransactionPageSizeChange}
              />
            )}
          </div>
        </DataState>
      </>
      )}
      </div>
    </div>
  );
}
