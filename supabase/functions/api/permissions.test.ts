import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

import {
  canManageTargetRole,
  DEFAULT_STAFF_PERMISSIONS,
  hasPermission,
  isSelfProfileRequest,
  isUuidSegment,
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

Deno.test("empty staff permissions do not grant business access", () => {
  const staff = auth("staff", {});
  assertEquals(hasPermission(staff, "orders", "create"), false);
  assertEquals(hasPermission(staff, "catalog", "read"), false);
});

Deno.test("materialized default staff can manage orders and read catalog inventory shipping", () => {
  const staff = auth("staff", DEFAULT_STAFF_PERMISSIONS);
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

Deno.test("permissionForRequest maps order restore-stock endpoint", () => {
  assertEquals(
    permissionForRequest("POST", ["api", "v1", "orders", "1", "restore-stock"]),
    { module: "orders", action: "restore_stock" },
  );
});

Deno.test("permissionForRequest maps inventory transaction update endpoint", () => {
  assertEquals(
    permissionForRequest("PUT", ["api", "v1", "inventory", "transactions", "1"]),
    { module: "inventory", action: "update" },
  );
});

Deno.test("permissionForRequest returns null for unknown subpaths", () => {
  assertEquals(
    permissionForRequest("GET", ["api", "v1", "orders", "1", "nope"]),
    null,
  );
  assertEquals(
    permissionForRequest("POST", ["api", "v1", "orders", "1", "nope"]),
    null,
  );
  assertEquals(
    permissionForRequest("GET", ["api", "v1", "statistics", "unknown"]),
    null,
  );
  assertEquals(
    permissionForRequest("POST", ["api", "v1", "users", "1", "nope"]),
    null,
  );
});

Deno.test("permissionForRequest maps user management endpoints", () => {
  const userId = "123e4567-e89b-12d3-a456-426614174000";
  assertEquals(
    permissionForRequest("GET", ["api", "v1", "users"]),
    { module: "users", action: "read" },
  );
  assertEquals(
    permissionForRequest("POST", ["api", "v1", "users"]),
    { module: "users", action: "create" },
  );
  assertEquals(
    permissionForRequest("PUT", ["api", "v1", "users", userId]),
    { module: "users", action: "update" },
  );
  assertEquals(
    permissionForRequest("POST", [
      "api",
      "v1",
      "users",
      userId,
      "reset-password",
    ]),
    { module: "users", action: "reset_password" },
  );
});

Deno.test("isUuidSegment accepts UUID-shaped route ids only", () => {
  assert(isUuidSegment("123e4567-e89b-12d3-a456-426614174000"));
  assert(isUuidSegment("123E4567-E89B-12D3-A456-426614174000"));
  assertEquals(isUuidSegment("user-1"), false);
  assertEquals(isUuidSegment("123e4567-e89b-12d3-a456"), false);
});

Deno.test("isSelfProfileRequest allows exact self-service profile routes", () => {
  assert(isSelfProfileRequest("GET", ["api", "v1", "me"]));
  assert(isSelfProfileRequest("PUT", ["api", "v1", "me"]));
  assert(isSelfProfileRequest("POST", ["api", "v1", "me", "change-password"]));
  assertEquals(isSelfProfileRequest("POST", ["api", "v1", "me"]), false);
  assertEquals(isSelfProfileRequest("GET", ["api", "v1", "me", "extra"]), false);
});

Deno.test("permissionForRequest returns null for malformed business paths", () => {
  assertEquals(
    permissionForRequest("GET", ["api", "v1", "products", "foo"]),
    null,
  );
  assertEquals(
    permissionForRequest("POST", ["api", "v1", "products", "foo"]),
    null,
  );
  assertEquals(
    permissionForRequest("PUT", ["api", "v1", "product-categories", "foo"]),
    null,
  );
  assertEquals(
    permissionForRequest("GET", ["api", "v1", "orders", "foo"]),
    null,
  );
  assertEquals(
    permissionForRequest("GET", ["api", "v1", "shipping-providers", "foo"]),
    null,
  );
  assertEquals(
    permissionForRequest("DELETE", [
      "api",
      "v1",
      "product-categories",
      "1",
      "anything",
    ]),
    null,
  );
  assertEquals(
    permissionForRequest("DELETE", [
      "api",
      "v1",
      "inventory",
      "transactions",
      "1",
      "anything",
    ]),
    null,
  );
  assertEquals(permissionForRequest("PUT", ["api", "v1", "users"]), null);
  assertEquals(
    permissionForRequest("PUT", ["api", "v1", "users", ""]),
    null,
  );
  assertEquals(
    permissionForRequest("POST", ["api", "v1", "users", "user-1"]),
    null,
  );
  assertEquals(
    permissionForRequest("PUT", ["api", "v1", "users", "not-a-uuid"]),
    null,
  );
  assertEquals(
    permissionForRequest("POST", [
      "api",
      "v1",
      "users",
      "not-a-uuid",
      "reset-password",
    ]),
    null,
  );
  assertEquals(
    permissionForRequest("POST", [
      "api",
      "v1",
      "users",
      "user-1",
      "reset-password",
      "extra",
    ]),
    null,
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

Deno.test("authenticateRequestWithDeps strips staff users permissions", async () => {
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
  Deno.env.set("SUPABASE_ANON_KEY", "anon-key");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

  const { authenticateRequestWithDeps } = await import("./auth.ts");
  const auth = await authenticateRequestWithDeps(
    new Request("http://localhost/api/v1/products", {
      headers: { authorization: "Bearer valid-token" },
    }),
    {
      getUser() {
        return Promise.resolve({
          user: { id: "user-1", email: "staff@example.com" },
          error: null,
        });
      },
      getProfile() {
        return Promise.resolve({
          id: "user-1",
          email: "profile@example.com",
          role: "staff",
          permissions: {
            users: ["read"],
            orders: ["read", "read", "delete"],
          },
        });
      },
    },
  );

  assertEquals(auth.permissions, { orders: ["read", "delete"] });
});
