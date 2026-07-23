import type { AppRole, AuthContext } from "./auth.ts";

export type PermissionModule =
  | "catalog"
  | "inventory"
  | "orders"
  | "shipping"
  | "sales"
  | "statistics"
  | "users";

export type PermissionAction =
  | "read"
  | "create"
  | "update"
  | "delete"
  | "import"
  | "export"
  | "update_status"
  | "restore_stock"
  | "reset_password";

export type PermissionSet = Partial<
  Record<PermissionModule, PermissionAction[]>
>;

export type RequiredPermission = {
  module: PermissionModule;
  action: PermissionAction;
};

export const DEFAULT_STAFF_PERMISSIONS: PermissionSet = {
  catalog: ["read"],
  orders: ["read", "create", "update", "update_status"],
  inventory: ["read"],
  shipping: ["read"],
};

const ALL_MODULES: PermissionModule[] = [
  "catalog",
  "inventory",
  "orders",
  "shipping",
  "sales",
  "statistics",
  "users",
];

const MODULE_ACTIONS: Record<PermissionModule, PermissionAction[]> = {
  catalog: ["read", "create", "update", "delete"],
  inventory: ["read", "import", "export", "update", "delete"],
  orders: [
    "read",
    "create",
    "update",
    "delete",
    "update_status",
    "restore_stock",
  ],
  shipping: ["read", "create", "update", "delete"],
  sales: ["read", "create", "update", "delete"],
  statistics: ["read"],
  users: ["read", "create", "update", "reset_password"],
};

export function hasPermission(
  auth: AuthContext,
  module: PermissionModule,
  action: PermissionAction,
): boolean {
  if (auth.role === "admin" || auth.role === "manager") return true;

  return auth.permissions[module]?.includes(action) ?? false;
}

export function canManageTargetRole(
  actorRole: AppRole,
  targetRole: AppRole,
): boolean {
  if (targetRole === "admin") return false;
  return actorRole === "admin" || actorRole === "manager";
}

export function normalizePermissions(
  role: AppRole,
  raw: unknown,
): PermissionSet {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const result: PermissionSet = {};
  const input = raw as Record<string, unknown>;

  for (const module of ALL_MODULES) {
    if (role === "staff" && module === "users") continue;

    const actions = input[module];
    if (!Array.isArray(actions)) continue;

    const allowed = MODULE_ACTIONS[module];
    const normalized = actions.filter((action): action is PermissionAction =>
      typeof action === "string" && allowed.includes(action as PermissionAction)
    );
    if (normalized.length) result[module] = [...new Set(normalized)];
  }

  return result;
}

export function permissionForRequest(
  method: string,
  segments: string[],
): RequiredPermission | null {
  const normalizedMethod = method.toUpperCase();
  const resource = segments[2];
  const id = segments[3];
  const action = segments[4];
  const hasValidId = isPositiveIntegerSegment(id);
  const isCollection = segments.length === 3;
  const isItem = hasValidId && segments.length === 4;
  const isItemAction = hasValidId && segments.length === 5;

  if (resource === "product-categories") {
    if (isCollection && normalizedMethod === "GET") {
      return { module: "catalog", action: "read" };
    }
    if (isCollection && normalizedMethod === "POST") {
      return { module: "catalog", action: "create" };
    }
    if (isItem && normalizedMethod === "PUT") {
      return { module: "catalog", action: "update" };
    }
    if (isItem && normalizedMethod === "DELETE") {
      return { module: "catalog", action: "delete" };
    }
  }

  if (resource === "products") {
    if (isCollection && normalizedMethod === "GET") {
      return { module: "catalog", action: "read" };
    }
    if (isCollection && normalizedMethod === "POST") {
      return { module: "catalog", action: "create" };
    }
    if (isItem && normalizedMethod === "GET") {
      return { module: "catalog", action: "read" };
    }
    if (isItem && normalizedMethod === "PUT") {
      return { module: "catalog", action: "update" };
    }
    if (isItem && normalizedMethod === "DELETE") {
      return { module: "catalog", action: "delete" };
    }
  }

  if (resource === "inventory") {
    const inventoryAction = segments[3];
    if (
      (inventoryAction === "transactions" || inventoryAction === "summary" ||
        inventoryAction === "import-options") &&
      segments.length === 4 && normalizedMethod === "GET"
    ) {
      return { module: "inventory", action: "read" };
    }
    if (
      inventoryAction === "imports" && segments.length === 4 &&
      normalizedMethod === "POST"
    ) {
      return { module: "inventory", action: "import" };
    }
    if (
      inventoryAction === "exports" && segments.length === 4 &&
      normalizedMethod === "POST"
    ) {
      return { module: "inventory", action: "export" };
    }
    if (
      inventoryAction === "transactions" &&
      isPositiveIntegerSegment(segments[4]) &&
      segments.length === 5 && normalizedMethod === "PUT"
    ) {
      return { module: "inventory", action: "update" };
    }
    if (
      inventoryAction === "transactions" &&
      isPositiveIntegerSegment(segments[4]) &&
      segments.length === 5 && normalizedMethod === "DELETE"
    ) {
      return { module: "inventory", action: "delete" };
    }
  }

  if (resource === "orders") {
    if (isCollection && normalizedMethod === "GET") {
      return { module: "orders", action: "read" };
    }
    if (isCollection && normalizedMethod === "POST") {
      return { module: "orders", action: "create" };
    }
    if (isItem && normalizedMethod === "GET") {
      return { module: "orders", action: "read" };
    }
    if (isItem && normalizedMethod === "PUT") {
      return { module: "orders", action: "update" };
    }
    if (isItem && normalizedMethod === "DELETE") {
      return { module: "orders", action: "delete" };
    }
    if (isItemAction && action === "status" && normalizedMethod === "PATCH") {
      return { module: "orders", action: "update_status" };
    }
    if (
      isItemAction && action === "restore-stock" && normalizedMethod === "POST"
    ) {
      return { module: "orders", action: "restore_stock" };
    }
  }

  if (resource === "shipping-providers") {
    if (isCollection && normalizedMethod === "GET") {
      return { module: "shipping", action: "read" };
    }
    if (isCollection && normalizedMethod === "POST") {
      return { module: "shipping", action: "create" };
    }
    if (isItem && normalizedMethod === "GET") {
      return { module: "shipping", action: "read" };
    }
    if (isItem && normalizedMethod === "PUT") {
      return { module: "shipping", action: "update" };
    }
    if (isItem && normalizedMethod === "DELETE") {
      return { module: "shipping", action: "delete" };
    }
  }

  if (
    resource === "statistics" && segments[3] === "business-summary" &&
    segments.length === 4 && normalizedMethod === "GET"
  ) {
    return { module: "statistics", action: "read" };
  }

  if (resource === "sales") {
    if (isCollection && normalizedMethod === "GET") {
      return { module: "sales", action: "read" };
    }
    if (isCollection && normalizedMethod === "POST") {
      return { module: "sales", action: "create" };
    }
    if (isItem && normalizedMethod === "PUT") {
      return { module: "sales", action: "update" };
    }
    if (isItem && normalizedMethod === "DELETE") {
      return { module: "sales", action: "delete" };
    }
  }

  if (resource === "users") {
    const hasUserId = isUuidSegment(id);
    if (isCollection && normalizedMethod === "GET") {
      return { module: "users", action: "read" };
    }
    if (isCollection && normalizedMethod === "POST") {
      return { module: "users", action: "create" };
    }
    if (hasUserId && segments.length === 4 && normalizedMethod === "PUT") {
      return { module: "users", action: "update" };
    }
    if (
      hasUserId && segments.length === 5 && action === "reset-password" &&
      normalizedMethod === "POST"
    ) {
      return { module: "users", action: "reset_password" };
    }
  }

  return null;
}

export function isSelfProfileRequest(
  method: string,
  segments: string[],
): boolean {
  const normalizedMethod = method.toUpperCase();
  if (
    segments.length === 3 && segments[0] === "api" &&
    segments[1] === "v1" &&
    segments[2] === "me" &&
    (normalizedMethod === "GET" || normalizedMethod === "PUT")
  ) {
    return true;
  }
  return segments.length === 4 && segments[0] === "api" &&
    segments[1] === "v1" &&
    segments[2] === "me" &&
    segments[3] === "change-password" &&
    normalizedMethod === "POST";
}

export function isUuidSegment(value: string | undefined): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(value);
}

function isPositiveIntegerSegment(value: string | undefined): boolean {
  return typeof value === "string" && /^[1-9]\d*$/.test(value);
}
