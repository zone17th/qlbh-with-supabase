import {
  BarChart3,
  Boxes,
  type LucideIcon,
  PackageSearch,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react";
import type { ComponentType } from "react";
import { DashboardPage } from "../pages/DashboardPage";
import { CatalogPage } from "../pages/CatalogPage";
import { InventoryPage } from "../pages/InventoryPage";
import { OrdersPage } from "../pages/OrdersPage";
import { ShippingProvidersPage } from "../pages/ShippingProvidersPage";
import { UsersPage } from "../pages/UsersPage";
import {
  hasPermission,
  type PermissionAction,
  type PermissionModule,
  type UserProfile,
} from "../shared/auth/permissions";

export interface AppRoute {
  path: string;
  label: string;
  icon: LucideIcon;
  element: ComponentType;
  module?: PermissionModule;
  action?: PermissionAction;
}

export const routes: AppRoute[] = [
  { path: "/dashboard", label: "Tổng quan", icon: BarChart3, element: DashboardPage, module: "statistics", action: "read" },
  { path: "/sales", label: "Sản phẩm", icon: PackageSearch, element: CatalogPage, module: "catalog", action: "read" },
  { path: "/inventory", label: "Kho", icon: Boxes, element: InventoryPage, module: "inventory", action: "read" },
  { path: "/orders", label: "Đơn hàng", icon: ShoppingCart, element: OrdersPage, module: "orders", action: "read" },
  { path: "/shipping-providers", label: "Đơn vị giao hàng", icon: Truck, element: ShippingProvidersPage, module: "shipping", action: "read" },
  { path: "/users", label: "Người dùng", icon: Users, element: UsersPage, module: "users", action: "read" },
];

export function getVisibleRoutes(profile: UserProfile | null): AppRoute[] {
  return routes.filter(
    (route) => !route.module || !route.action || hasPermission(profile, route.module, route.action),
  );
}

export function getFirstAllowedPath(profile: UserProfile | null): string {
  if (profile?.must_change_password) return "/change-password";
  return getVisibleRoutes(profile)[0]?.path ?? "/profile";
}

export function canAccessPath(profile: UserProfile | null, path: string): boolean {
  if (path === "/change-password") return true;
  if (profile?.must_change_password) return false;
  if (path === "/profile") return true;

  const route = routes.find((item) => item.path === path);
  if (!route) return false;
  return !route.module || !route.action || hasPermission(profile, route.module, route.action);
}

export function getAllowedPath(profile: UserProfile | null, path?: string): string {
  return path && canAccessPath(profile, path) ? path : getFirstAllowedPath(profile);
}
