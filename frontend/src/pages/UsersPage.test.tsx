import { describe, expect, it, vi } from "vitest";

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => ({ profile: null }),
}));

vi.mock("../services/userService", () => ({
  userService: {},
}));

import { canSelectRole } from "./UsersPage";

describe("canSelectRole", () => {
  it("does not allow anyone to select admin", () => {
    expect(canSelectRole("admin", "admin")).toBe(false);
    expect(canSelectRole("manager", "admin")).toBe(false);
    expect(canSelectRole("staff", "admin")).toBe(false);
  });

  it("allows admin and manager to select manager or staff", () => {
    expect(canSelectRole("admin", "manager")).toBe(true);
    expect(canSelectRole("admin", "staff")).toBe(true);
    expect(canSelectRole("manager", "manager")).toBe(true);
    expect(canSelectRole("manager", "staff")).toBe(true);
  });

  it("does not allow staff to select roles", () => {
    expect(canSelectRole("staff", "manager")).toBe(false);
    expect(canSelectRole("staff", "staff")).toBe(false);
  });
});
