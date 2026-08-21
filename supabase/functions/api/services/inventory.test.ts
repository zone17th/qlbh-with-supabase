import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

import { HttpError } from "../http.ts";

const inventoryModule = await import("./inventory.ts");
const updateManualImportTransactionWithDeps =
  (inventoryModule as any).updateManualImportTransactionWithDeps;
const reverseOrderExportTransactionsWithDeps =
  (inventoryModule as any).reverseOrderExportTransactionsWithDeps;

function makeImportTransaction(overrides: Record<string, unknown> = {}) {
  return {
    id: 10,
    product_id: 1,
    product_name: "Ao thun",
    variant_name: "Den",
    import_price: "100.00",
    quantity: "10.000000",
    transaction_type: "IMPORT",
    source: "MANUAL",
    source_id: null,
    batch_code: "IMP-TEST",
    invoice_file: "old.pdf",
    import_transaction_id: null,
    transaction_date: "2026-07-01",
    note: "old note",
    ...overrides,
  };
}

function makeDeps({
  linkedOrders = [],
  orderItemsByOrderId = {},
  transaction = makeImportTransaction(),
  usedQuantity = 0n,
}: {
  linkedOrders?: Array<Record<string, unknown>>;
  orderItemsByOrderId?: Record<number, Array<Record<string, unknown>>>;
  transaction?: Record<string, unknown> | null;
  usedQuantity?: bigint;
} = {}) {
  const calls = {
    linkedOrderItemPriceUpdates: [] as Array<{
      importTransactionId: number;
      orderIds: number[];
      importPrice: bigint;
    }>,
    orderCostUpdates: [] as Array<{ orderId: number; patch: Record<string, unknown> }>,
    transactionUpdates: [] as Array<{ id: number; patch: Record<string, unknown> }>,
  };
  return {
    calls,
    deps: {
      getTransaction() {
        return Promise.resolve(transaction);
      },
      getManualImportUsage() {
        return Promise.resolve({ linkedOrders, usedQuantity });
      },
      listOrderItemsForCost(orderId: number) {
        return Promise.resolve(orderItemsByOrderId[orderId] ?? []);
      },
      updateLinkedOrderItemPrices(
        importTransactionId: number,
        orderIds: number[],
        importPrice: bigint,
      ) {
        calls.linkedOrderItemPriceUpdates.push({
          importTransactionId,
          orderIds,
          importPrice,
        });
        return Promise.resolve();
      },
      updateOrderCosts(orderId: number, patch: Record<string, unknown>) {
        calls.orderCostUpdates.push({ orderId, patch });
        return Promise.resolve();
      },
      updateTransaction(id: number, patch: Record<string, unknown>) {
        calls.transactionUpdates.push({ id, patch });
        return Promise.resolve({ ...transaction, ...patch });
      },
    },
  };
}

Deno.test("updateManualImportTransactionWithDeps rejects non-manual imports", async () => {
  const { deps } = makeDeps({
    transaction: makeImportTransaction({ transaction_type: "EXPORT" }),
  });

  await assertRejects(
    () =>
      updateManualImportTransactionWithDeps(10, {
        importPrice: 100,
        quantity: 10,
      }, deps),
    HttpError,
    "Chỉ có thể chỉnh sửa lô nhập kho thủ công",
  );
});

Deno.test("updateManualImportTransactionWithDeps rejects quantity below used quantity", async () => {
  const { deps } = makeDeps({ usedQuantity: 6_000_000n });

  await assertRejects(
    () =>
      updateManualImportTransactionWithDeps(10, {
        importPrice: 100,
        quantity: 5,
      }, deps),
    HttpError,
    "Đã dùng: 6",
  );
});

Deno.test("updateManualImportTransactionWithDeps blocks price changes linked to orders without explicit cascade", async () => {
  const { deps } = makeDeps({
    linkedOrders: [{
      id: 20,
      order_code: "ORD-001",
      status: "CREATED",
      total_amount: "500.00",
      shipping_fee: "20.00",
      extra_cost_total: "10.00",
      actual_shipping_fee: null,
      additional_cost: null,
      actual_profit: null,
    }],
  });

  const error = await assertRejects(
    () =>
      updateManualImportTransactionWithDeps(10, {
        importPrice: 120,
        quantity: 10,
      }, deps),
    HttpError,
    "Lô nhập này đã được dùng trong đơn hàng",
  );

  assertEquals(error.status, 409);
  assertEquals((error as any).details, {
    code: "IMPORT_PRICE_LINKED_ORDERS",
    orders: ["ORD-001"],
  });
});

Deno.test("updateManualImportTransactionWithDeps cascades import price to linked order costs when confirmed", async () => {
  const { calls, deps } = makeDeps({
    linkedOrders: [{
      id: 20,
      order_code: "ORD-001",
      status: "SHIPPING",
      total_amount: "500.00",
      shipping_fee: "20.00",
      extra_cost_total: "10.00",
      actual_shipping_fee: "25.00",
      additional_cost: "5.00",
      actual_profit: "270.00",
    }],
    orderItemsByOrderId: {
      20: [
        { quantity: "2.000000", import_unit_price: "120.00" },
        { quantity: "1.000000", import_unit_price: "10.00" },
      ],
    },
  });

  const result = await updateManualImportTransactionWithDeps(10, {
    importPrice: 120,
    invoiceFile: "new.pdf",
    note: "updated",
    quantity: 10,
    transactionDate: "2026-07-23",
    updateLinkedOrdersCost: true,
  }, deps);

  assertEquals(calls.linkedOrderItemPriceUpdates, [{
    importTransactionId: 10,
    orderIds: [20],
    importPrice: 12000n,
  }]);
  assertEquals(calls.orderCostUpdates, [{
    orderId: 20,
    patch: {
      actual_profit: "220.00",
      estimated_cost_total: "250.00",
      projected_profit: "220.00",
    },
  }]);
  assertEquals(calls.transactionUpdates, [{
    id: 10,
    patch: {
      import_price: "120.00",
      invoice_file: "new.pdf",
      note: "updated",
      quantity: "10.000000",
      transaction_date: "2026-07-23",
    },
  }]);
  assertEquals(result.importPrice, 120);
  assertEquals(result.invoiceFile, "new.pdf");
});

Deno.test("reverseOrderExportTransactionsWithDeps deletes order exports without creating return imports", async () => {
  const calls = {
    insertedRows: [] as Record<string, unknown>[],
    deletedIds: [] as number[],
  };

  await reverseOrderExportTransactionsWithDeps(160, {
    listOrderExports(orderId: number) {
      assertEquals(orderId, 160);
      return Promise.resolve([
        {
          id: 470,
          product_id: 41,
          product_name: "Switch Silent",
          variant_name: "Outemu Silent Peach V3",
          import_price: "1894.00",
          quantity: "30.000000",
          transaction_type: "EXPORT",
          source: "ORDER",
          source_id: 160,
          transaction_date: "2026-08-11",
        },
      ]);
    },
    insertTransaction(row: Record<string, unknown>) {
      calls.insertedRows.push(row);
      return Promise.resolve();
    },
    deleteTransaction(id: number) {
      calls.deletedIds.push(id);
      return Promise.resolve();
    },
  });

  assertEquals(calls.insertedRows, []);
  assertEquals(calls.deletedIds, [470]);
});
