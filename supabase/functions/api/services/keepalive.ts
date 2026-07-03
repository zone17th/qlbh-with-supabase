import { db, unwrap } from "../db.ts";

type KeepaliveDb = {
  from(table: string): {
    select(columns: string, options: { count: "exact"; head: true }): {
      limit(count: number): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
    };
  };
};

export async function keepalive(client: KeepaliveDb = db) {
  await unwrap(
    client
      .from("user_profiles")
      .select("id", { count: "exact", head: true })
      .limit(1),
  );
  return { ok: true, checkedAt: new Date().toISOString() };
}
