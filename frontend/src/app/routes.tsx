import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { AppLayout } from "../layouts/AppLayout";
import { CatalogPage } from "../pages/CatalogPage";
import { InventoryPage } from "../pages/InventoryPage";
import { OrdersPage } from "../pages/OrdersPage";
import { ShippingProvidersPage } from "../pages/ShippingProvidersPage";
import { DashboardPage } from "../pages/DashboardPage";
import { LoginPage } from "../pages/LoginPage";
import { ProfilePage } from "../pages/ProfilePage";
import { RegisterPage } from "../pages/RegisterPage";
import { UsersPage } from "../pages/UsersPage";
import { getFirstAllowedPath } from "../routes/routes";
import { RequireAuth } from "../shared/auth/RequireAuth";
import { useAuth } from "../shared/auth/useAuth";

function ProtectedPage({ children }: { children: ReactNode }) {
  const location = useLocation();

  return (
    <RequireAuth>
      <AppLayout activePath={location.pathname}>{children}</AppLayout>
    </RequireAuth>
  );
}

function FirstAllowedRedirect() {
  const { profile } = useAuth();

  return <Navigate replace to={getFirstAllowedPath(profile)} />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<LoginPage />} path="/login" />
      <Route element={<RegisterPage />} path="/register" />
      <Route
        element={
          <ProtectedPage>
            <FirstAllowedRedirect />
          </ProtectedPage>
        }
        path="/"
      />
      <Route
        element={
          <ProtectedPage>
            <DashboardPage />
          </ProtectedPage>
        }
        path="/dashboard"
      />
      <Route
        element={
          <ProtectedPage>
            <CatalogPage />
          </ProtectedPage>
        }
        path="/sales"
      />
      <Route
        element={
          <ProtectedPage>
            <InventoryPage />
          </ProtectedPage>
        }
        path="/inventory"
      />
      <Route
        element={
          <ProtectedPage>
            <OrdersPage />
          </ProtectedPage>
        }
        path="/orders"
      />
      <Route
        element={
          <ProtectedPage>
            <ShippingProvidersPage />
          </ProtectedPage>
        }
        path="/shipping-providers"
      />
      <Route
        element={
          <ProtectedPage>
            <UsersPage />
          </ProtectedPage>
        }
        path="/users"
      />
      <Route
        element={
          <ProtectedPage>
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
