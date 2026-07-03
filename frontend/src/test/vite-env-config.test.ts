import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("vite env configuration", () => {
  it("loads VITE_* variables from the repository root .env file", () => {
    const configSource = readFileSync(join(process.cwd(), "vite.config.ts"), "utf8");

    expect(configSource).toMatch(/envDir:\s*["']\.\.["']/);
  });

  it("maps existing Supabase env names to frontend VITE env without exposing every Supabase secret", () => {
    const configSource = readFileSync(join(process.cwd(), "vite.config.ts"), "utf8");

    expect(configSource).toContain('loadEnv(mode, "..", "")');
    expect(configSource).toContain('env.VITE_SUPABASE_URL ?? env.SUPABASE_URL');
    expect(configSource).toContain('env.VITE_SUPABASE_ANON_KEY ?? env.SUPABASE_ANON_KEY');
    expect(configSource).not.toContain('envPrefix: "SUPABASE_"');
    expect(configSource).not.toContain("envPrefix: ['VITE_', 'SUPABASE_']");
  });

  it("documents Supabase frontend auth variables", () => {
    const envExample = readFileSync(join(process.cwd(), "..", ".env.example"), "utf8");

    expect(envExample).toContain("VITE_SUPABASE_URL=");
    expect(envExample).toContain("VITE_SUPABASE_ANON_KEY=");
  });
});
