import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(process.cwd(), "..");

describe("Supabase security configuration", () => {
  it("disables local public signup", () => {
    const config = readFileSync(join(root, "supabase", "config.toml"), "utf8");

    expect(config).toMatch(/\[auth\][\s\S]*enable_signup\s*=\s*false/);
  });

  it("removes direct authenticated access to business tables", () => {
    const migration = readFileSync(
      join(root, "supabase", "migrations", "202607020003_lockdown_auth_surface.sql"),
      "utf8",
    );

    expect(migration).toContain("drop policy if exists product_categories_authenticated_all");
    expect(migration).toContain("drop policy if exists sale_records_authenticated_all");
    expect(migration).toContain("revoke all on product_categories from public, anon, authenticated");
    expect(migration).toContain("revoke all on sale_records from public, anon, authenticated");
    expect(migration).not.toMatch(/create\s+policy\s+\w+_authenticated_all/i);
  });

  it("does not grant default business access to unexpected auth signups", () => {
    const migration = readFileSync(
      join(root, "supabase", "migrations", "202607020003_lockdown_auth_surface.sql"),
      "utf8",
    );

    expect(migration).toContain("values (new.id, coalesce(new.email, ''), 'staff', '{}'::jsonb)");
  });
});
