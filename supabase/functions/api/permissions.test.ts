import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  canManageTargetRole,
  DEFAULT_STAFF_PERMISSIONS,
  hasPermission,
  normalizePermissions,
  permissionForRequest,
} from "./permissions.ts";
import type { AuthContext } from "./auth.ts";

function auth(role: AuthContext["role"], permissions = {}) {
  return {
    userId: "u1",
    email: "user@example.com",
    role,
    permissions,
  } satisfies AuthContext;
}

Deno.test("admin and manager have all business permissions", () => {
  assert(hasPermission(auth("admin"), "statistics", "read"));
  assert(hasPermission(auth("manager"), "inventory", "export"));
});

Deno.test("default staff can manage orders and read catalog inventory shipping", () => {
  const staff = auth("staff", {});
  assert(hasPermission(staff, "orders", "create"));
  assert(hasPermission(staff, "orders", "update_status"));
  assert(hasPermission(staff, "catalog", "read"));
  assert(hasPermission(staff, "inventory", "read"));
  assert(hasPermission(staff, "shipping", "read"));
});

Deno.test("default staff cannot see statistics or sales", () => {
  const staff = auth("staff", {});
  assertEquals(hasPermission(staff, "statistics", "read"), false);
  assertEquals(hasPermission(staff, "sales", "read"), false);
});

Deno.test("staff custom permissions allow assigned actions only", () => {
  const staff = auth("staff", { inventory: ["read", "import"] });
  assert(hasPermission(staff, "inventory", "import"));
  assertEquals(hasPermission(staff, "inventory", "export"), false);
});

Deno.test("admin and manager can manage manager and staff but not admin", () => {
  assert(canManageTargetRole("admin", "manager"));
  assert(canManageTargetRole("admin", "staff"));
  assert(canManageTargetRole("manager", "manager"));
  assert(canManageTargetRole("manager", "staff"));
  assertEquals(canManageTargetRole("admin", "admin"), false);
  assertEquals(canManageTargetRole("manager", "admin"), false);
});

Deno.test("permissionForRequest maps order status endpoint", () => {
  assertEquals(
    permissionForRequest("PATCH", ["api", "v1", "orders", "1", "status"]),
    { module: "orders", action: "update_status" },
  );
});

Deno.test("normalizePermissions strips users permissions from staff", () => {
  assertEquals(
    normalizePermissions("staff", {
      users: ["read"],
      orders: ["read"],
      unknown: ["read"],
    }),
    { orders: ["read"] },
  );
});

Deno.test("default staff permissions are stable", () => {
  assertEquals(DEFAULT_STAFF_PERMISSIONS.statistics, undefined);
});
