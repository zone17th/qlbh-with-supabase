export type AppRole = "admin" | "manager" | "staff";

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

export type PermissionSet = Partial<Record<PermissionModule, PermissionAction[]>>;

export type UserProfile = {
  id: string;
  email: string | null;
  role: AppRole;
  full_name: string | null;
  date_of_birth: string | null;
  permissions: PermissionSet;
};

export const DEFAULT_STAFF_PERMISSIONS: PermissionSet = {
  catalog: ["read"],
  orders: ["read", "create", "update", "update_status"],
  inventory: ["read"],
  shipping: ["read"],
};

export function hasPermission(
  profile: UserProfile | null,
  module: PermissionModule,
  action: PermissionAction,
): boolean {
  if (!profile) return false;
  if (profile.role === "admin" || profile.role === "manager") return true;

  const permissions = Object.keys(profile.permissions).length
    ? profile.permissions
    : DEFAULT_STAFF_PERMISSIONS;
  return permissions[module]?.includes(action) ?? false;
}

export function canManageUsers(profile: UserProfile | null): boolean {
  return profile?.role === "admin" || profile?.role === "manager";
}
