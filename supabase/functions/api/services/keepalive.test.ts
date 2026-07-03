import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

const { keepalive } = await import("./keepalive.ts");

Deno.test("keepalive touches user_profiles with a head query", async () => {
  const calls: unknown[] = [];
  const db = {
    from(table: string) {
      calls.push(["from", table]);
      return {
        select(columns: string, options: unknown) {
          calls.push(["select", columns, options]);
          return {
            limit(count: number) {
              calls.push(["limit", count]);
              return Promise.resolve({ data: null, error: null });
            },
          };
        },
      };
    },
  };

  const result = await keepalive(db);

  assertEquals(result.ok, true);
  assertEquals(calls, [
    ["from", "user_profiles"],
    ["select", "id", { count: "exact", head: true }],
    ["limit", 1],
  ]);
});
