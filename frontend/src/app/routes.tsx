import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { AppLayout } from "../layouts/AppLayout";
import { ChangePasswordPage } from "../pages/ChangePasswordPage";
import { CatalogPage } from "../pages/CatalogPage";
import { InventoryPage } from "../pages/InventoryPage";
import { OrdersPage } from "../pages/OrdersPage";
import { ShippingProvidersPage } from "../pages/ShippingProvidersPage";
import { DashboardPage } from "../pages/DashboardPage";
import { LoginPage } from "../pages/LoginPage";
import { ProfilePage } from "../pages/ProfilePage";
import { UsersPage } from "../pages/UsersPage";
import { canAccessPath, getFirstAllowedPath } from "../routes/routes";
import { RequireAuth } from "../shared/auth/RequireAuth";
import { useAuth } from "../shared/auth/useAuth";

function ProtectedPage({ children, path }: { children: ReactNode; path?: string }) {
  const location = useLocation();

  return (
    <RequireAuth>
      <ProtectedRouteContent activePath={location.pathname} path={path}>
        {children}
      </ProtectedRouteContent>
    </RequireAuth>
  );
}

function ProtectedRouteContent({
  activePath,
  children,
  path,
}: {
  activePath: string;
  children: ReactNode;
  path?: string;
}) {
  const { profile } = useAuth();

  if (path && !canAccessPath(profile, path)) {
    return <Navigate replace to={getFirstAllowedPath(profile)} />;
  }

  return <AppLayout activePath={activePath}>{children}</AppLayout>;
}

function FirstAllowedRedirect() {
  const { profile } = useAuth();

  return <Navigate replace to={getFirstAllowedPath(profile)} />;
}

function ChangePasswordRoute() {
  const location = useLocation();
  const setupToken = new URLSearchParams(location.search).get("token")?.trim();

  if (setupToken) {
    return (
      <main className="min-h-screen bg-canvas px-4 py-10">
        <ChangePasswordPage />
      </main>
    );
  }

  return (
    <ProtectedPage path="/change-password">
      <ChangePasswordPage />
    </ProtectedPage>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<LoginPage />} path="/login" />
      <Route
        element={
          <ProtectedPage>
            <FirstAllowedRedirect />
          </ProtectedPage>
        }
        path="/"
      />
      <Route
        element={<ChangePasswordRoute />}
        path="/change-password"
      />
      <Route
        element={
          <ProtectedPage path="/dashboard">
            <DashboardPage />
          </ProtectedPage>
        }
        path="/dashboard"
      />
      <Route
        element={
          <ProtectedPage path="/sales">
            <CatalogPage />
          </ProtectedPage>
        }
        path="/sales"
      />
      <Route
        element={
          <ProtectedPage path="/inventory">
            <InventoryPage />
          </ProtectedPage>
        }
        path="/inventory"
      />
      <Route
        element={
          <ProtectedPage path="/orders">
            <OrdersPage />
          </ProtectedPage>
        }
        path="/orders"
      />
      <Route
        element={
          <ProtectedPage path="/shipping-providers">
            <ShippingProvidersPage />
          </ProtectedPage>
        }
        path="/shipping-providers"
      />
      <Route
        element={
          <ProtectedPage path="/users">
            <UsersPage />
          </ProtectedPage>
        }
        path="/users"
      />
      <Route
        element={
          <ProtectedPage path="/profile">
            <ProfilePage />
          </ProtectedPage>
        }
        path="/profile"
      />
      <Route
        element={
          <ProtectedPage>
            <FirstAllowedRedirect />
          </ProtectedPage>
        }
        path="*"
      />
    </Routes>
  );
}
