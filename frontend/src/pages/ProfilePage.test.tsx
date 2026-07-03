import { describe, expect, it, vi } from "vitest";

vi.mock("../shared/auth/supabase", () => ({
  supabase: {
    auth: {
      updateUser: vi.fn(),
    },
  },
}));

import { calculateAge } from "./ProfilePage";

describe("calculateAge", () => {
  it("returns age when birthday already happened this year", () => {
    expect(calculateAge("1990-03-15", new Date("2026-07-03T00:00:00"))).toBe(36);
  });

  it("returns age before birthday this year", () => {
    expect(calculateAge("1990-12-15", new Date("2026-07-03T00:00:00"))).toBe(35);
  });
});
