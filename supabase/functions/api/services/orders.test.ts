import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

const ordersModule = await import("./orders.ts");
const statusHistoryNote = (ordersModule as any).statusHistoryNote;

Deno.test("statusHistoryNote describes in-store completion without a second history entry", () => {
  assertEquals(
    statusHistoryNote("IN_STORE", "COMPLETED"),
    "Khách đã thanh toán tại quầy",
  );
});

Deno.test("statusHistoryNote uses the Vietnamese status label for normal transitions", () => {
  assertEquals(
    statusHistoryNote("ONLINE", "SHIPPING"),
    "Cập nhật trạng thái sang Đang giao",
  );
});
