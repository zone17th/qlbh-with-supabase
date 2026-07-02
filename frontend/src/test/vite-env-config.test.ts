import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("vite env configuration", () => {
  it("loads VITE_* variables from the repository root .env file", () => {
    const configSource = readFileSync(join(process.cwd(), "vite.config.ts"), "utf8");

    expect(configSource).toMatch(/envDir:\s*["']\.\.["']/);
  });

  it("documents Supabase frontend auth variables", () => {
    const envExample = readFileSync(join(process.cwd(), "..", ".env.example"), "utf8");

    expect(envExample).toContain("VITE_SUPABASE_URL=");
    expect(envExample).toContain("VITE_SUPABASE_ANON_KEY=");
  });
});
