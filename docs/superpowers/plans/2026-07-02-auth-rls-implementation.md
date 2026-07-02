# Auth RLS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Supabase Auth, persistent login/logout/register, admin/staff roles, Edge Function auth gating, and RLS so business data is no longer publicly accessible.

**Architecture:** The React app signs users in with Supabase Auth and sends the Supabase access token to the existing Edge Function. The Edge Function keeps using service-role database access for existing business logic, but every `/api/v1/*` route validates the bearer token and role first. RLS is enabled as database defense-in-depth and to prevent direct anonymous table access.

**Tech Stack:** React 18, Vite, TypeScript, TanStack Query, Supabase JS v2, Supabase Edge Functions on Deno, PostgreSQL RLS.

---

## File Map

- Modify: `frontend/package.json` and `frontend/package-lock.json` by running `npm install @supabase/supabase-js`.
- Modify: `.env.example` with frontend Supabase public env keys.
- Modify: `frontend/src/vite-env.d.ts` to type Supabase env keys.
- Create: `frontend/src/shared/auth/supabase.ts` for the browser Supabase client.
- Create: `frontend/src/shared/auth/AuthProvider.tsx` for session state, login, register, logout.
- Create: `frontend/src/shared/auth/useAuth.ts` for the auth hook.
- Create: `frontend/src/shared/auth/RequireAuth.tsx` for protected routes.
- Create: `frontend/src/pages/LoginPage.tsx` and `frontend/src/pages/RegisterPage.tsx`.
- Modify: `frontend/src/app/providers.tsx` to mount `AuthProvider`.
- Modify: `frontend/src/app/routes.tsx` to add public auth routes and protect app routes.
- Modify: `frontend/src/layouts/AppLayout.tsx` to display the signed-in user and perform logout.
- Modify: `frontend/src/services/api.ts` to attach bearer tokens and avoid JSON `Content-Type` on GET.
- Create: `frontend/src/shared/auth/AuthProvider.test.tsx`, `frontend/src/shared/auth/RequireAuth.test.tsx`, and `frontend/src/services/api.test.ts`.
- Create: `supabase/migrations/202607020001_auth_rls.sql` for profile role table, signup trigger, and RLS policies.
- Rename: `supabase/policies/permit_all.sql` to `supabase/policies/permit_all.deprecated.sql` and replace its content with a warning comment.
- Create: `supabase/functions/api/auth.ts` for bearer parsing, token validation, profile lookup, and role checks.
- Create: `supabase/functions/api/auth.test.ts` for Deno unit checks around missing/malformed bearer tokens and role decisions.
- Modify: `supabase/functions/api/types.ts` to include auth context on `RouteContext`.
- Modify: `supabase/functions/api/index.ts` to call the auth gate for `/api/v1/*`.
- Modify: `supabase/config.toml` to enable local Auth while keeping `functions.api.verify_jwt = false`.
- Modify: `README.md`, `BUILD_AND_DEPLOY.md`, and `docs/TODO_UNKNOWNS.md`.

---

### Task 1: Add Frontend Supabase Client

**Files:**
- Modify: `frontend/package.json`
- Modify: `frontend/package-lock.json`
- Modify: `.env.example`
- Modify: `frontend/src/vite-env.d.ts`
- Create: `frontend/src/shared/auth/supabase.ts`
- Test: `frontend/src/test/vite-env-config.test.ts`

- [ ] **Step 1: Install frontend Supabase JS**

Run:

```powershell
cd frontend
npm install @supabase/supabase-js
```

Expected: `frontend/package.json` contains `@supabase/supabase-js`; `frontend/package-lock.json` is updated.

- [ ] **Step 2: Update env examples**

Edit `.env.example` so the frontend section contains:

```text
# Frontend
VITE_API_BASE_URL=https://<project-ref>.functions.supabase.co/api/api/v1
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

- [ ] **Step 3: Type env keys**

Edit `frontend/src/vite-env.d.ts`:

```ts
/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
```

- [ ] **Step 4: Create Supabase browser client**

Create `frontend/src/shared/auth/supabase.ts`:

```ts
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
```

- [ ] **Step 5: Extend env config test**

Edit `frontend/src/test/vite-env-config.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("vite env configuration", () => {
  it("loads VITE_* variables from the repository root .env file", () => {
    const configSource = readFileSync(join(process.cwd(), "vite.config.ts"), "utf8");

    expect(configSource).toMatch(/envDir:\s*["']\.\.["']/);
  });

  it("documents Supabase frontend auth variables", () => {
    const envExample = readFileSync(join(process.cwd(), "..", ".env.example"), "utf8");

    expect(envExample).toContain("VITE_SUPABASE_URL=");
    expect(envExample).toContain("VITE_SUPABASE_ANON_KEY=");
  });
});
```

- [ ] **Step 6: Run frontend test**

Run:

```powershell
cd frontend
npm test -- src/test/vite-env-config.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add .env.example frontend/package.json frontend/package-lock.json frontend/src/vite-env.d.ts frontend/src/shared/auth/supabase.ts frontend/src/test/vite-env-config.test.ts
git commit -m "feat: add frontend supabase auth client"
```

---

### Task 2: Add Auth Session Provider

**Files:**
- Create: `frontend/src/shared/auth/AuthProvider.tsx`
- Create: `frontend/src/shared/auth/useAuth.ts`
- Create: `frontend/src/shared/auth/AuthProvider.test.tsx`
- Modify: `frontend/src/app/providers.tsx`

- [ ] **Step 1: Write provider test**

Create `frontend/src/shared/auth/AuthProvider.test.tsx`:

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Session, User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "./AuthProvider";
import { useAuth } from "./useAuth";

const signOut = vi.fn();
const signInWithPassword = vi.fn();
const signUp = vi.fn();
const getSession = vi.fn();
const onAuthStateChange = vi.fn();

vi.mock("./supabase", () => ({
  supabase: {
    auth: {
      getSession,
      onAuthStateChange,
      signInWithPassword,
      signOut,
      signUp,
    },
  },
}));

function makeSession(email = "admin@example.com"): Session {
  return {
    access_token: "token",
    refresh_token: "refresh",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: { id: "user-1", email } as User,
  };
}

function Probe() {
  const auth = useAuth();
  return (
    <div>
      <div data-testid="loading">{String(auth.isLoading)}</div>
      <div data-testid="email">{auth.user?.email ?? "none"}</div>
      <button onClick={() => auth.login("admin@example.com", "secret")}>login</button>
      <button onClick={() => auth.logout()}>logout</button>
    </div>
  );
}

describe("AuthProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue({ data: { session: makeSession() }, error: null });
    onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    signInWithPassword.mockResolvedValue({ data: { session: makeSession() }, error: null });
    signOut.mockResolvedValue({ error: null });
    signUp.mockResolvedValue({ data: { session: null }, error: null });
  });

  it("restores the current Supabase session", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    expect(screen.getByTestId("email")).toHaveTextContent("admin@example.com");
  });

  it("calls Supabase login and logout", async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await user.click(screen.getByRole("button", { name: "login" }));
    await user.click(screen.getByRole("button", { name: "logout" }));

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "admin@example.com",
      password: "secret",
    });
    expect(signOut).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd frontend
npm test -- src/shared/auth/AuthProvider.test.tsx
```

Expected: FAIL because `AuthProvider.tsx` and `useAuth.ts` do not exist.

- [ ] **Step 3: Implement auth provider**

Create `frontend/src/shared/auth/AuthProvider.tsx`:

```tsx
import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { supabase } from "./supabase";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  login(email: string, password: string): Promise<void>;
  register(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

function authErrorMessage(error: { message: string } | null): string {
  return error?.message ?? "Authentication failed";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setIsLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(authErrorMessage(error));
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) throw new Error(authErrorMessage(error));
  }, []);

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(authErrorMessage(error));
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      isLoading,
      login,
      register,
      logout,
    }),
    [isLoading, login, logout, register, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
```

Create `frontend/src/shared/auth/useAuth.ts`:

```ts
import { useContext } from "react";

import { AuthContext } from "./AuthProvider";

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
```

- [ ] **Step 4: Mount provider**

Edit `frontend/src/app/providers.tsx`:

```tsx
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { BrowserRouter, HashRouter } from "react-router-dom";
import { queryClient } from "../shared/api/query";
import { AuthProvider } from "../shared/auth/AuthProvider";

const isNative = window.location.protocol === "file:";
const Router = isNative ? HashRouter : BrowserRouter;

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthProvider>{children}</AuthProvider>
      </Router>
    </QueryClientProvider>
  );
}
```

- [ ] **Step 5: Run provider test**

Run:

```powershell
cd frontend
npm test -- src/shared/auth/AuthProvider.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/shared/auth/AuthProvider.tsx frontend/src/shared/auth/useAuth.ts frontend/src/shared/auth/AuthProvider.test.tsx frontend/src/app/providers.tsx
git commit -m "feat: add auth session provider"
```

---

### Task 3: Add Login, Register, Protected Routes, And Logout UI

**Files:**
- Create: `frontend/src/shared/auth/RequireAuth.tsx`
- Create: `frontend/src/shared/auth/RequireAuth.test.tsx`
- Create: `frontend/src/pages/LoginPage.tsx`
- Create: `frontend/src/pages/RegisterPage.tsx`
- Modify: `frontend/src/app/routes.tsx`
- Modify: `frontend/src/layouts/AppLayout.tsx`

- [ ] **Step 1: Write route guard test**

Create `frontend/src/shared/auth/RequireAuth.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { RequireAuth } from "./RequireAuth";

const authState = vi.hoisted(() => ({
  isLoading: false,
  user: null as { email?: string } | null,
}));

vi.mock("./useAuth", () => ({
  useAuth: () => authState,
}));

function Harness() {
  return (
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route element={<div>Login Page</div>} path="/login" />
        <Route
          element={
            <RequireAuth>
              <div>Secret Dashboard</div>
            </RequireAuth>
          }
          path="/dashboard"
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("RequireAuth", () => {
  it("redirects unauthenticated users to login", () => {
    authState.user = null;

    render(<Harness />);

    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("renders children for authenticated users", () => {
    authState.user = { email: "admin@example.com" };

    render(<Harness />);

    expect(screen.getByText("Secret Dashboard")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd frontend
npm test -- src/shared/auth/RequireAuth.test.tsx
```

Expected: FAIL because `RequireAuth.tsx` does not exist.

- [ ] **Step 3: Implement route guard**

Create `frontend/src/shared/auth/RequireAuth.tsx`:

```tsx
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "./useAuth";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <div className="min-h-screen bg-canvas" aria-busy="true" />;
  }

  if (!user) {
    return <Navigate replace state={{ from: location }} to="/login" />;
  }

  return <>{children}</>;
}
```

- [ ] **Step 4: Add login page**

Create `frontend/src/pages/LoginPage.tsx`:

```tsx
import { LogIn } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { LogoIcon } from "../components/LogoIcon";
import { useAuth } from "../shared/auth/useAuth";

type LocationState = { from?: { pathname?: string } };

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState | null)?.from?.pathname ?? "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Đăng nhập thất bại");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-4 py-10">
      <form className="w-full max-w-sm bg-white border border-divider rounded-lg p-6 shadow-sm space-y-5" onSubmit={handleSubmit}>
        <div className="flex items-center gap-3">
          <LogoIcon size={40} />
          <div>
            <h1 className="text-xl font-semibold text-ink">Đăng nhập</h1>
            <p className="text-sm text-muted">MiniSello</p>
          </div>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <label className="block text-sm font-medium text-ink">
          Email
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="block text-sm font-medium text-ink">
          Mật khẩu
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2" required type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={isSubmitting} type="submit">
          <LogIn size={18} />
          Đăng nhập
        </button>
        <p className="text-center text-sm text-muted">
          Chưa có tài khoản? <Link className="font-medium text-brand-700" to="/register">Đăng ký</Link>
        </p>
      </form>
    </main>
  );
}
```

- [ ] **Step 5: Add register page**

Create `frontend/src/pages/RegisterPage.tsx`:

```tsx
import { UserPlus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { LogoIcon } from "../components/LogoIcon";
import { useAuth } from "../shared/auth/useAuth";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await register(email, password);
      navigate("/dashboard", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Đăng ký thất bại");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-4 py-10">
      <form className="w-full max-w-sm bg-white border border-divider rounded-lg p-6 shadow-sm space-y-5" onSubmit={handleSubmit}>
        <div className="flex items-center gap-3">
          <LogoIcon size={40} />
          <div>
            <h1 className="text-xl font-semibold text-ink">Đăng ký</h1>
            <p className="text-sm text-muted">Tài khoản mới mặc định là admin</p>
          </div>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <label className="block text-sm font-medium text-ink">
          Email
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="block text-sm font-medium text-ink">
          Mật khẩu
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2" minLength={6} required type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={isSubmitting} type="submit">
          <UserPlus size={18} />
          Đăng ký
        </button>
        <p className="text-center text-sm text-muted">
          Đã có tài khoản? <Link className="font-medium text-brand-700" to="/login">Đăng nhập</Link>
        </p>
      </form>
    </main>
  );
}
```

- [ ] **Step 6: Protect routes**

Edit `frontend/src/app/routes.tsx`:

```tsx
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppLayout } from "../layouts/AppLayout";
import { CatalogPage } from "../pages/CatalogPage";
import { InventoryPage } from "../pages/InventoryPage";
import { OrdersPage } from "../pages/OrdersPage";
import { ShippingProvidersPage } from "../pages/ShippingProvidersPage";
import { DashboardPage } from "../pages/DashboardPage";
import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import { RequireAuth } from "../shared/auth/RequireAuth";

function ProtectedApp() {
  const location = useLocation();

  return (
    <RequireAuth>
      <AppLayout activePath={location.pathname}>
        <Routes>
          <Route element={<Navigate replace to="/dashboard" />} path="/" />
          <Route element={<DashboardPage />} path="/dashboard" />
          <Route element={<CatalogPage />} path="/sales" />
          <Route element={<InventoryPage />} path="/inventory" />
          <Route element={<OrdersPage />} path="/orders" />
          <Route element={<ShippingProvidersPage />} path="/shipping-providers" />
          <Route element={<Navigate replace to="/dashboard" />} path="*" />
        </Routes>
      </AppLayout>
    </RequireAuth>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<LoginPage />} path="/login" />
      <Route element={<RegisterPage />} path="/register" />
      <Route element={<ProtectedApp />} path="/*" />
    </Routes>
  );
}
```

- [ ] **Step 7: Wire logout UI**

Edit the imports in `frontend/src/layouts/AppLayout.tsx`:

```tsx
import { Bell, LogOut } from "lucide-react";
import { type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { routes } from "../routes/routes";
import { LogoIcon } from "../components/LogoIcon";
import { queryClient } from "../shared/api/query";
import { useAuth } from "../shared/auth/useAuth";
```

Inside `AppLayout`, add:

```tsx
const navigate = useNavigate();
const { logout, user } = useAuth();
const initials = user?.email?.slice(0, 2).toUpperCase() ?? "AD";

async function handleLogout() {
  await logout();
  queryClient.clear();
  navigate("/login", { replace: true });
}
```

Replace the hardcoded avatar text with:

```tsx
{initials}
```

Replace the sidebar logout button with:

```tsx
<button
  className="w-full py-2.5 text-sm font-medium text-muted bg-canvas hover:bg-red-50 hover:text-red-600 rounded-xl transition-colors inline-flex items-center justify-center gap-2"
  onClick={handleLogout}
  type="button"
>
  <LogOut size={16} />
  Đăng xuất
</button>
```

- [ ] **Step 8: Run route/auth tests**

Run:

```powershell
cd frontend
npm test -- src/shared/auth/RequireAuth.test.tsx src/shared/auth/AuthProvider.test.tsx
```

Expected: PASS.

- [ ] **Step 9: Commit**

```powershell
git add frontend/src/shared/auth/RequireAuth.tsx frontend/src/shared/auth/RequireAuth.test.tsx frontend/src/pages/LoginPage.tsx frontend/src/pages/RegisterPage.tsx frontend/src/app/routes.tsx frontend/src/layouts/AppLayout.tsx
git commit -m "feat: add auth pages and protected routes"
```

---

### Task 4: Attach Bearer Tokens In The Frontend API Client

**Files:**
- Modify: `frontend/src/services/api.ts`
- Create: `frontend/src/services/api.test.ts`

- [ ] **Step 1: Write API client tests**

Create `frontend/src/services/api.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();

vi.mock("../shared/auth/supabase", () => ({
  supabase: {
    auth: { getSession },
  },
}));

describe("api client", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    getSession.mockResolvedValue({
      data: { session: { access_token: "access-token" } },
      error: null,
    });
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true, data: { ok: true } }),
    }) as typeof fetch;
  });

  it("attaches bearer token without JSON content type for GET", async () => {
    const { api } = await import("./api");

    await api.get("/products", { page: 0 });

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/products?page=0"), {
      headers: {
        Authorization: "Bearer access-token",
      },
    });
  });

  it("keeps JSON content type for POST", async () => {
    const { api } = await import("./api");

    await api.post("/products", { name: "Phone" });

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/products"), {
      method: "POST",
      body: JSON.stringify({ name: "Phone" }),
      headers: {
        Authorization: "Bearer access-token",
        "Content-Type": "application/json",
      },
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd frontend
npm test -- src/services/api.test.ts
```

Expected: FAIL because current `api.ts` always sends JSON `Content-Type` and has no bearer token.

- [ ] **Step 3: Implement token attachment**

Edit `frontend/src/services/api.ts`:

```ts
import type { ApiResponse, PagedData } from "../types/models";
import { toQuery } from "../utils/format";
import { supabase } from "../shared/auth/supabase";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

async function authHeaders(hasBody: boolean): Promise<HeadersInit> {
  const { data } = await supabase.auth.getSession();
  const headers: Record<string, string> = {};
  if (data.session?.access_token) {
    headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  if (hasBody) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const hasBody = options.body !== undefined;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(await authHeaders(hasBody)),
      ...(options.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!response.ok || !payload?.success) {
    if (response.status === 401) {
      await supabase.auth.signOut();
    }
    throw new Error(payload?.message ?? `HTTP ${response.status}`);
  }
  return payload.data;
}

export const api = {
  get<T>(path: string, params?: Record<string, string | number | boolean | null | undefined>) {
    return request<T>(`${path}${params ? toQuery(params) : ""}`);
  },
  post<T>(path: string, body?: unknown) {
    return request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
  },
  put<T>(path: string, body?: unknown) {
    return request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}) });
  },
  patch<T>(path: string, body?: unknown) {
    return request<T>(path, { method: "PATCH", body: JSON.stringify(body ?? {}) });
  },
  delete<T>(path: string) {
    return request<T>(path, { method: "DELETE" });
  },
};

export type PageParams = {
  page?: number;
  size?: number;
  keyword?: string;
};

export type PageResult<T> = PagedData<T>;
```

- [ ] **Step 4: Run API client tests**

Run:

```powershell
cd frontend
npm test -- src/services/api.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add frontend/src/services/api.ts frontend/src/services/api.test.ts
git commit -m "feat: attach auth token to api requests"
```

---

### Task 5: Add Auth Profile Table And RLS Migration

**Files:**
- Create: `supabase/migrations/202607020001_auth_rls.sql`
- Rename: `supabase/policies/permit_all.sql` to `supabase/policies/permit_all.deprecated.sql`
- Modify: `supabase/config.toml`

- [ ] **Step 1: Create migration**

Create `supabase/migrations/202607020001_auth_rls.sql`:

```sql
create type app_role as enum ('admin', 'staff');

create table user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role app_role not null default 'admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_user_profiles_updated_at before update on user_profiles
for each row execute function set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, role)
  values (new.id, coalesce(new.email, ''), 'admin');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table user_profiles enable row level security;
alter table product_categories enable row level security;
alter table products enable row level security;
alter table product_variants enable row level security;
alter table inventory_transactions enable row level security;
alter table sales_orders enable row level security;
alter table sales_order_items enable row level security;
alter table sales_order_extra_costs enable row level security;
alter table sales_order_shipping_history enable row level security;
alter table shipping_providers enable row level security;
alter table shipping_provider_shippers enable row level security;
alter table sale_records enable row level security;

create or replace function public.current_user_role()
returns app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.user_profiles where id = auth.uid()
$$;

create policy user_profiles_read_own
on user_profiles for select
using (id = auth.uid());

create policy user_profiles_admin_read_all
on user_profiles for select
using (public.current_user_role() = 'admin');

create policy user_profiles_admin_update
on user_profiles for update
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy product_categories_authenticated_all on product_categories for all to authenticated using (true) with check (true);
create policy products_authenticated_all on products for all to authenticated using (true) with check (true);
create policy product_variants_authenticated_all on product_variants for all to authenticated using (true) with check (true);
create policy inventory_transactions_authenticated_all on inventory_transactions for all to authenticated using (true) with check (true);
create policy sales_orders_authenticated_all on sales_orders for all to authenticated using (true) with check (true);
create policy sales_order_items_authenticated_all on sales_order_items for all to authenticated using (true) with check (true);
create policy sales_order_extra_costs_authenticated_all on sales_order_extra_costs for all to authenticated using (true) with check (true);
create policy sales_order_shipping_history_authenticated_all on sales_order_shipping_history for all to authenticated using (true) with check (true);
create policy shipping_providers_authenticated_all on shipping_providers for all to authenticated using (true) with check (true);
create policy shipping_provider_shippers_authenticated_all on shipping_provider_shippers for all to authenticated using (true) with check (true);
create policy sale_records_authenticated_all on sale_records for all to authenticated using (true) with check (true);
```

- [ ] **Step 2: Deprecate permit-all policy file**

Rename `supabase/policies/permit_all.sql` to `supabase/policies/permit_all.deprecated.sql` and replace content with:

```sql
-- Deprecated.
-- Do not apply this file to production.
-- Public permit-all RLS policies were replaced by authenticated-only policies
-- in supabase/migrations/202607020001_auth_rls.sql.
```

- [ ] **Step 3: Enable local auth config**

Edit `supabase/config.toml`:

```toml
[auth]
enabled = true
site_url = "http://localhost:5173"
additional_redirect_urls = ["http://localhost:5173"]
jwt_expiry = 3600

[functions.api]
verify_jwt = false
```

Keep all existing unrelated config unchanged.

- [ ] **Step 4: Run local migration reset**

Run:

```powershell
supabase db reset
```

Expected: reset completes; no SQL error around `auth.users`, policies, or triggers.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/202607020001_auth_rls.sql supabase/policies/permit_all.deprecated.sql supabase/config.toml
git add -u supabase/policies/permit_all.sql
git commit -m "feat: add authenticated rls policies"
```

---

### Task 6: Add Edge Function Auth Helper

**Files:**
- Create: `supabase/functions/api/auth.ts`
- Create: `supabase/functions/api/auth.test.ts`
- Modify: `supabase/functions/api/types.ts`

- [ ] **Step 1: Write Deno auth tests**

Create `supabase/functions/api/auth.test.ts`:

```ts
import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_ANON_KEY", "anon-key");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");

const { getBearerToken, requireRole } = await import("./auth.ts");
const { HttpError } = await import("./http.ts");

Deno.test("getBearerToken rejects missing authorization", () => {
  assertRejects(
    () => Promise.resolve(getBearerToken(new Headers())),
    HttpError,
    "Missing authorization token",
  );
});

Deno.test("getBearerToken rejects malformed authorization", () => {
  assertRejects(
    () => Promise.resolve(getBearerToken(new Headers({ authorization: "Token abc" }))),
    HttpError,
    "Missing authorization token",
  );
});

Deno.test("getBearerToken returns bearer token", () => {
  const token = getBearerToken(new Headers({ authorization: "Bearer abc.def" }));

  assertEquals(token, "abc.def");
});

Deno.test("requireRole allows matching role", () => {
  requireRole({ userId: "u1", email: "a@example.com", role: "admin" }, ["admin"]);
});

Deno.test("requireRole rejects insufficient role", () => {
  assertRejects(
    () => Promise.resolve(requireRole({ userId: "u1", email: "a@example.com", role: "staff" }, ["admin"])),
    HttpError,
    "Insufficient permission",
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
deno test --allow-env supabase/functions/api/auth.test.ts --config supabase/functions/api/deno.json
```

Expected: FAIL because `auth.ts` does not exist.

- [ ] **Step 3: Implement auth helper**

Create `supabase/functions/api/auth.ts`:

```ts
import { createClient, type User } from "@supabase/supabase-js";
import { db, maybeOne } from "./db.ts";
import { HttpError } from "./http.ts";

export type AppRole = "admin" | "staff";

export type AuthContext = {
  userId: string;
  email: string | null;
  role: AppRole;
};

type UserProfileRow = {
  id: string;
  email: string;
  role: AppRole;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

if (!supabaseUrl || !anonKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY for auth");
}

const authClient = createClient(supabaseUrl, anonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export function getBearerToken(headers: Headers): string {
  const authorization = headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) throw new HttpError(401, "Missing authorization token");
  return match[1];
}

export async function authenticateRequest(request: Request): Promise<AuthContext> {
  const token = getBearerToken(request.headers);
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Invalid or expired authorization token");
  return await loadAuthContext(data.user);
}

async function loadAuthContext(user: User): Promise<AuthContext> {
  const profile = await maybeOne<UserProfileRow>(
    db.from("user_profiles").select("id,email,role").eq("id", user.id).maybeSingle(),
  );
  if (!profile) throw new HttpError(403, "User profile is missing");
  return {
    userId: profile.id,
    email: profile.email || user.email ?? null,
    role: profile.role,
  };
}

export function requireRole(auth: AuthContext, roles: AppRole[]): void {
  if (!roles.includes(auth.role)) {
    throw new HttpError(403, "Insufficient permission");
  }
}
```

- [ ] **Step 4: Add auth context type to route context**

Edit `supabase/functions/api/types.ts` and add:

```ts
import type { AuthContext } from "./auth.ts";
```

Then extend `RouteContext` with:

```ts
auth: AuthContext | null;
```

- [ ] **Step 5: Run Deno auth tests**

Run:

```powershell
deno test --allow-env supabase/functions/api/auth.test.ts --config supabase/functions/api/deno.json
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add supabase/functions/api/auth.ts supabase/functions/api/auth.test.ts supabase/functions/api/types.ts
git commit -m "feat: add edge auth helper"
```

---

### Task 7: Gate Edge Function Business Routes

**Files:**
- Modify: `supabase/functions/api/index.ts`
- Modify: `supabase/functions/api/types.ts`

- [ ] **Step 1: Add auth import**

Edit `supabase/functions/api/index.ts` imports:

```ts
import { authenticateRequest, requireRole } from "./auth.ts";
```

- [ ] **Step 2: Add route permission helper**

Add this above `async function route`:

```ts
function isBusinessApi(segments: string[]): boolean {
  return segments[0] === "api" && segments[1] === "v1";
}

function requiredRoles(resource: string | undefined): Array<"admin" | "staff"> {
  if (!resource) return ["admin", "staff"];
  if (resource === "user-profiles") return ["admin"];
  return ["admin", "staff"];
}
```

- [ ] **Step 3: Gate request before routing**

Inside `Deno.serve`, after `path` is computed and before `ctx` is created, add:

```ts
const segments = path.split("/").filter(Boolean);
const resource = segments[2];
const auth = isBusinessApi(segments) ? await authenticateRequest(request) : null;
if (auth) requireRole(auth, requiredRoles(resource));
```

Then create `ctx` with `segments` and `auth`:

```ts
const ctx: RouteContext = {
  method: request.method.toUpperCase(),
  path,
  segments,
  query: url.searchParams,
  request,
  auth,
};
```

- [ ] **Step 4: Verify OPTIONS and health stay public**

Run the function locally:

```powershell
supabase functions serve api --no-verify-jwt
```

In another shell:

```powershell
curl.exe -i -X OPTIONS http://127.0.0.1:54321/functions/v1/api/api/v1/products
curl.exe -i http://127.0.0.1:54321/functions/v1/api/health
curl.exe -i http://127.0.0.1:54321/functions/v1/api/api/v1/products
```

Expected:

- OPTIONS returns `204`.
- Health returns `200 OK`.
- Products without `Authorization` returns JSON wrapper with HTTP `401`.

- [ ] **Step 5: Commit**

```powershell
git add supabase/functions/api/index.ts supabase/functions/api/types.ts
git commit -m "feat: require auth for business api routes"
```

---

### Task 8: Update Docs And Deployment Instructions

**Files:**
- Modify: `README.md`
- Modify: `BUILD_AND_DEPLOY.md`
- Modify: `docs/TODO_UNKNOWNS.md`
- Modify: `docs/API_MAPPING.md`
- Modify: `docs/DATABASE_MAPPING.md`
- Modify: `docs/BUSINESS_RULES_MAPPING.md`

- [ ] **Step 1: Update README authorization section**

Replace the current authorization bullet in `README.md` with:

```md
- Authorization: Supabase Auth with `admin` and `staff` roles. New signups default to `admin` in the first secured phase.
```

Replace quick start function serve command with:

```bash
supabase functions serve api --no-verify-jwt
```

Add a note under it:

```md
`--no-verify-jwt` is intentional for this multi-route function: `/health` and CORS preflight stay public, while `/api/v1/*` validates JWT inside the function.
```

- [ ] **Step 2: Update build/deploy env docs**

In `BUILD_AND_DEPLOY.md`, add frontend env keys:

```text
VITE_API_BASE_URL=https://<project-ref>.functions.supabase.co/api/api/v1
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

Remove instructions to apply `supabase/policies/permit_all.sql`.

Document smoke checks:

```bash
curl https://<project-ref>.functions.supabase.co/api/health
curl -i https://<project-ref>.functions.supabase.co/api/api/v1/product-categories
```

Expected: health is `200`; unauthenticated category call is `401`.

- [ ] **Step 3: Update unknowns and mappings**

In `docs/TODO_UNKNOWNS.md`, replace the real auth unknown with:

```md
1. Fine-grained staff permissions: phase one adds real auth and `admin`/`staff`, but staff has the same business permissions as admin except user/profile management.
```

Update mappings so they no longer describe the app as public/permit-all.

- [ ] **Step 4: Run doc grep**

Run:

```powershell
rg -n "permitAll|permit-all|public|--no-verify-jwt|No real authorization" README.md BUILD_AND_DEPLOY.md docs supabase
```

Expected: only intentional notes remain, with `--no-verify-jwt` explained as custom route-level JWT verification.

- [ ] **Step 5: Commit**

```powershell
git add README.md BUILD_AND_DEPLOY.md docs/API_MAPPING.md docs/DATABASE_MAPPING.md docs/BUSINESS_RULES_MAPPING.md docs/TODO_UNKNOWNS.md
git commit -m "docs: update auth deployment guidance"
```

---

### Task 9: End-To-End Verification

**Files:**
- No new source files.
- Verify all files changed in Tasks 1-8.

- [ ] **Step 1: Run frontend tests**

Run:

```powershell
cd frontend
npm test
```

Expected: PASS.

- [ ] **Step 2: Run frontend build**

Run:

```powershell
cd frontend
npm run build
```

Expected: PASS and `frontend/dist` generated.

- [ ] **Step 3: Run Deno tests**

Run:

```powershell
deno test --allow-env supabase/functions/api --config supabase/functions/api/deno.json
```

Expected: PASS.

- [ ] **Step 4: Reset local database**

Run:

```powershell
supabase db reset
```

Expected: PASS.

- [ ] **Step 5: Manual local smoke test**

Run:

```powershell
supabase functions serve api --no-verify-jwt
cd frontend
npm run dev
```

Open `http://localhost:5173`.

Expected:

- `/dashboard` redirects to `/login`.
- Register succeeds.
- Registered user can see dashboard.
- `select role from user_profiles;` shows `admin`.
- Logout returns to `/login`.
- Unauthenticated API call returns `401`.

- [ ] **Step 6: Final commit if verification required file changes**

If verification revealed documentation or test fixes, commit them:

```powershell
git add <changed-files>
git commit -m "chore: stabilize auth rls verification"
```

If no files changed, do not create an empty commit.
