# Role Permissions User Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace public signup with internal user management, add `manager` and detailed staff permissions, add self profile/password flows, and move navigation into a responsive Vietnamese header.

**Architecture:** Keep Supabase Auth as identity and keep Edge Function as the business permission boundary. Store role/profile/permission metadata in `user_profiles`, use server-side Supabase Admin API only in Edge Function user-management endpoints, and let the frontend consume profile/permission APIs for route visibility and action buttons.

**Tech Stack:** React 18, Vite, TypeScript, TailwindCSS, TanStack Query, Supabase JS v2, Supabase Edge Functions on Deno, PostgreSQL JSONB permissions.

---

## File Map

- Create: `supabase/migrations/202607020002_role_permissions_profiles.sql` for `manager`, profile fields, permissions JSONB, and safer signup defaults.
- Modify: `supabase/functions/api/auth.ts` to include `permissions` and helpers on `AuthContext`.
- Create: `supabase/functions/api/permissions.ts` for permission constants, default staff permissions, endpoint-to-permission mapping, and target-role rules.
- Create: `supabase/functions/api/permissions.test.ts` for permission resolver tests.
- Create: `supabase/functions/api/services/users.ts` for `/me` and `/users` APIs.
- Modify: `supabase/functions/api/index.ts` to enforce permission actions and route `/me`/`/users`.
- Modify: `supabase/functions/api/types.ts` for profile/permission types if needed.
- Modify: `frontend/src/shared/auth/AuthProvider.tsx` and `frontend/src/shared/auth/useAuth.ts` to expose profile and permissions.
- Create: `frontend/src/shared/auth/permissions.ts` for frontend permission helpers.
- Create: `frontend/src/services/userService.ts` for `/me` and `/users`.
- Create: `frontend/src/pages/ProfilePage.tsx` and tests for date-of-birth/age/password validation.
- Create: `frontend/src/pages/UsersPage.tsx` and tests for role/permission constraints.
- Modify: `frontend/src/app/routes.tsx` to remove `/register`, add `/profile` and `/users`, and protect routes by permission.
- Delete or stop using: `frontend/src/pages/RegisterPage.tsx`.
- Modify: `frontend/src/routes/routes.ts` for Vietnamese labels and permission metadata.
- Modify: `frontend/src/layouts/AppLayout.tsx` to remove sidebar/bottom nav and add responsive header navigation.
- Modify page text in existing pages/components where visible English or unaccented Vietnamese remains.
- Modify docs: `README.md`, `BUILD_AND_DEPLOY.md`, `docs/API_MAPPING.md`, `docs/DATABASE_MAPPING.md`, `docs/BUSINESS_RULES_MAPPING.md`, `docs/TODO_UNKNOWNS.md`.

---

### Task 1: Migration For Manager, Profile Fields, And Permissions

**Files:**
- Create: `supabase/migrations/202607020002_role_permissions_profiles.sql`
- Test: manual SQL review and `supabase db reset` where CLI is available

- [ ] **Step 1: Create migration**

Create `supabase/migrations/202607020002_role_permissions_profiles.sql`:

```sql
alter type app_role add value if not exists 'manager';

alter table user_profiles
add column if not exists full_name text,
add column if not exists date_of_birth date,
add column if not exists permissions jsonb not null default '{}'::jsonb;

alter table user_profiles
drop constraint if exists user_profiles_full_name_length;

alter table user_profiles
add constraint user_profiles_full_name_length
check (full_name is null or char_length(trim(full_name)) <= 120);

alter table user_profiles
drop constraint if exists user_profiles_date_of_birth_valid;

alter table user_profiles
add constraint user_profiles_date_of_birth_valid
check (date_of_birth is null or date_of_birth <= current_date);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, role, permissions)
  values (new.id, coalesce(new.email, ''), 'staff', '{}'::jsonb)
  on conflict (id) do nothing;
  return new;
end;
$$;
```

- [ ] **Step 2: Verify local migration if CLI exists**

Run:

```powershell
npx supabase db reset
```

Expected: migration applies without SQL errors. If Docker/Supabase CLI is unavailable, record the exact blocker and continue with static review.

- [ ] **Step 3: Commit**

```powershell
git add supabase/migrations/202607020002_role_permissions_profiles.sql
git commit -m "feat: add manager role and profile permissions"
```

---

### Task 2: Backend Permission Model

**Files:**
- Modify: `supabase/functions/api/auth.ts`
- Create: `supabase/functions/api/permissions.ts`
- Create: `supabase/functions/api/permissions.test.ts`

- [ ] **Step 1: Write permission tests**

Create `supabase/functions/api/permissions.test.ts`:

```ts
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

Deno.test("manager can manage manager and staff but not admin", () => {
  assert(canManageTargetRole("manager", "manager"));
  assert(canManageTargetRole("manager", "staff"));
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
```

- [ ] **Step 2: Implement permission module**

Create `supabase/functions/api/permissions.ts`:

```ts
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

export type PermissionSet = Partial<Record<PermissionModule, PermissionAction[]>>;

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
  inventory: ["read", "import", "export", "delete"],
  orders: ["read", "create", "update", "delete", "update_status", "restore_stock"],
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
  const permissions = Object.keys(auth.permissions).length
    ? auth.permissions
    : DEFAULT_STAFF_PERMISSIONS;
  return permissions[module]?.includes(action) ?? false;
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
  const resource = segments[2];
  const id = segments[3];
  const action = segments[4];

  if (resource === "product-categories" || resource === "products") {
    if (method === "GET") return { module: "catalog", action: "read" };
    if (method === "POST") return { module: "catalog", action: "create" };
    if (id && method === "PUT") return { module: "catalog", action: "update" };
    if (id && method === "DELETE") return { module: "catalog", action: "delete" };
  }

  if (resource === "inventory") {
    const inventoryAction = segments[3];
    if (method === "GET") return { module: "inventory", action: "read" };
    if (inventoryAction === "imports" && method === "POST") return { module: "inventory", action: "import" };
    if (inventoryAction === "exports" && method === "POST") return { module: "inventory", action: "export" };
    if (inventoryAction === "transactions" && segments[4] && method === "DELETE") return { module: "inventory", action: "delete" };
  }

  if (resource === "orders") {
    if (method === "GET") return { module: "orders", action: "read" };
    if (method === "POST") return { module: "orders", action: "create" };
    if (id && !action && method === "PUT") return { module: "orders", action: "update" };
    if (id && !action && method === "DELETE") return { module: "orders", action: "delete" };
    if (id && action === "status" && method === "PATCH") return { module: "orders", action: "update_status" };
    if (id && action === "restore-stock" && method === "POST") return { module: "orders", action: "restore_stock" };
  }

  if (resource === "shipping-providers") {
    if (method === "GET") return { module: "shipping", action: "read" };
    if (method === "POST") return { module: "shipping", action: "create" };
    if (id && method === "PUT") return { module: "shipping", action: "update" };
    if (id && method === "DELETE") return { module: "shipping", action: "delete" };
  }

  if (resource === "statistics" && method === "GET") return { module: "statistics", action: "read" };

  if (resource === "sales") {
    if (method === "GET") return { module: "sales", action: "read" };
    if (method === "POST") return { module: "sales", action: "create" };
    if (id && method === "PUT") return { module: "sales", action: "update" };
    if (id && method === "DELETE") return { module: "sales", action: "delete" };
  }

  if (resource === "users") {
    if (method === "GET") return { module: "users", action: "read" };
    if (method === "POST") return { module: "users", action: "create" };
    if (id && method === "PUT") return { module: "users", action: "update" };
    if (id && action === "reset-password" && method === "POST") return { module: "users", action: "reset_password" };
  }

  return null;
}
```

- [ ] **Step 3: Update auth context**

Modify `supabase/functions/api/auth.ts`:

```ts
import type { PermissionSet } from "./permissions.ts";
```

Update role and context:

```ts
export type AppRole = "admin" | "manager" | "staff";

export type AuthContext = {
  userId: string;
  email: string | null;
  role: AppRole;
  permissions: PermissionSet;
};
```

Update profile row:

```ts
type UserProfileRow = {
  id: string;
  email: string;
  role: AppRole;
  permissions: PermissionSet | null;
};
```

Update profile select:

```ts
db.from("user_profiles").select("id,email,role,permissions").eq("id", userId).maybeSingle()
```

Update `authContext` return:

```ts
permissions: profile.permissions ?? {},
```

- [ ] **Step 4: Run tests if Deno exists**

Run:

```powershell
deno test --allow-env supabase/functions/api --config supabase/functions/api/deno.json
```

Expected: PASS. If Deno is unavailable, run `git diff --check` and record the blocker.

- [ ] **Step 5: Commit**

```powershell
git add supabase/functions/api/auth.ts supabase/functions/api/permissions.ts supabase/functions/api/permissions.test.ts
git commit -m "feat: add backend permission model"
```

---

### Task 3: Enforce Endpoint Permissions In Edge Function

**Files:**
- Modify: `supabase/functions/api/index.ts`
- Test: `supabase/functions/api/permissions.test.ts`

- [ ] **Step 1: Import permission checks**

Modify `supabase/functions/api/index.ts`:

```ts
import { hasPermission, permissionForRequest } from "./permissions.ts";
```

- [ ] **Step 2: Replace broad role gate with permission gate**

Replace the existing `requiredRoles` helper and `requireRole` call with:

```ts
function enforcePermission(auth: AuthContext, method: string, segments: string[]) {
  const permission = permissionForRequest(method, segments);
  if (!permission) return;
  if (!hasPermission(auth, permission.module, permission.action)) {
    throw new HttpError(403, "Insufficient permission");
  }
}
```

Use it in `Deno.serve` after auth:

```ts
const method = request.method.toUpperCase();
const auth = isBusinessApi(segments)
  ? await authenticateRequest(request)
  : null;
if (auth) enforcePermission(auth, method, segments);

const ctx: RouteContext = {
  method,
  path,
  segments,
  query: url.searchParams,
  request,
  auth,
};
```

Remove unused `requireRole` import.

- [ ] **Step 3: Run static and Deno checks**

Run:

```powershell
git diff --check
deno test --allow-env supabase/functions/api --config supabase/functions/api/deno.json
```

Expected: PASS if Deno exists. If unavailable, note blocker.

- [ ] **Step 4: Commit**

```powershell
git add supabase/functions/api/index.ts
git commit -m "feat: enforce endpoint permissions"
```

---

### Task 4: Add User And Profile APIs

**Files:**
- Create: `supabase/functions/api/services/users.ts`
- Modify: `supabase/functions/api/index.ts`
- Modify: `supabase/functions/api/db.ts` if an admin auth client is needed
- Test: `supabase/functions/api/services/users.test.ts`

- [ ] **Step 1: Create user service skeleton**

Create `supabase/functions/api/services/users.ts`:

```ts
import { createClient } from "@supabase/supabase-js";
import { badRequest, HttpError, trimOrNull } from "../http.ts";
import type { AuthContext, AppRole } from "../auth.ts";
import { canManageTargetRole, normalizePermissions, type PermissionSet } from "../permissions.ts";
import { db, maybeOne, unwrap } from "../db.ts";

type UserProfile = {
  id: string;
  email: string;
  role: AppRole;
  full_name: string | null;
  date_of_birth: string | null;
  permissions: PermissionSet;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for user admin");
}

const adminAuth = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function normalizeName(value: unknown): string | null {
  const trimmed = trimOrNull(value);
  if (trimmed && trimmed.length > 120) badRequest("Tên không được vượt quá 120 ký tự");
  return trimmed;
}

function normalizeBirthDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    badRequest("Ngày sinh không hợp lệ");
  }
  if (Date.parse(`${value}T00:00:00Z`) > Date.now()) {
    badRequest("Ngày sinh không được ở tương lai");
  }
  return value;
}

export async function getMe(auth: AuthContext) {
  const profile = await maybeOne<UserProfile>(
    db.from("user_profiles").select("id,email,role,full_name,date_of_birth,permissions").eq("id", auth.userId).maybeSingle(),
  );
  if (!profile) throw new HttpError(404, "Không tìm thấy hồ sơ người dùng");
  return profile;
}

export async function updateMe(auth: AuthContext, body: Record<string, unknown> | null) {
  const fullName = normalizeName(body?.fullName);
  const dateOfBirth = normalizeBirthDate(body?.dateOfBirth);
  return await unwrap(
    db.from("user_profiles")
      .update({ full_name: fullName, date_of_birth: dateOfBirth })
      .eq("id", auth.userId)
      .select("id,email,role,full_name,date_of_birth,permissions")
      .single(),
  );
}
```

- [ ] **Step 2: Add list/create/update/reset functions**

Append:

```ts
function requireUserManager(auth: AuthContext) {
  if (auth.role !== "admin" && auth.role !== "manager") {
    throw new HttpError(403, "Insufficient permission");
  }
}

function normalizeTargetRole(value: unknown): AppRole {
  if (value === "manager" || value === "staff") return value;
  badRequest("Vai trò không hợp lệ");
}

function normalizePassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 6) {
    badRequest("Mật khẩu phải có ít nhất 6 ký tự");
  }
  return value;
}

async function getTargetProfile(userId: string) {
  const profile = await maybeOne<UserProfile>(
    db.from("user_profiles").select("id,email,role,full_name,date_of_birth,permissions").eq("id", userId).maybeSingle(),
  );
  if (!profile) throw new HttpError(404, "Không tìm thấy người dùng");
  return profile;
}

export async function listUsers(auth: AuthContext) {
  requireUserManager(auth);
  let query = db.from("user_profiles")
    .select("id,email,role,full_name,date_of_birth,permissions,created_at,updated_at")
    .order("created_at", { ascending: false });
  if (auth.role === "manager") query = query.neq("role", "admin");
  return await unwrap(query);
}

export async function createUser(auth: AuthContext, body: Record<string, unknown> | null) {
  requireUserManager(auth);
  const email = trimOrNull(body?.email);
  if (!email) badRequest("Email là bắt buộc");
  const password = normalizePassword(body?.password);
  const role = normalizeTargetRole(body?.role);
  if (!canManageTargetRole(auth.role, role)) throw new HttpError(403, "Insufficient permission");

  const { data, error } = await adminAuth.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {},
  });
  if (error || !data.user) throw new HttpError(400, error?.message ?? "Không tạo được người dùng");

  const profile = {
    id: data.user.id,
    email,
    role,
    full_name: normalizeName(body?.fullName),
    date_of_birth: normalizeBirthDate(body?.dateOfBirth),
    permissions: normalizePermissions(role, body?.permissions),
  };

  return await unwrap(
    db.from("user_profiles").upsert(profile).select("id,email,role,full_name,date_of_birth,permissions").single(),
  );
}

export async function updateUser(auth: AuthContext, userId: string, body: Record<string, unknown> | null) {
  requireUserManager(auth);
  const current = await getTargetProfile(userId);
  if (!canManageTargetRole(auth.role, current.role)) throw new HttpError(403, "Insufficient permission");
  const role = body?.role === undefined ? current.role : normalizeTargetRole(body.role);
  if (!canManageTargetRole(auth.role, role)) throw new HttpError(403, "Insufficient permission");

  return await unwrap(
    db.from("user_profiles")
      .update({
        role,
        full_name: normalizeName(body?.fullName),
        date_of_birth: normalizeBirthDate(body?.dateOfBirth),
        permissions: normalizePermissions(role, body?.permissions),
      })
      .eq("id", userId)
      .select("id,email,role,full_name,date_of_birth,permissions")
      .single(),
  );
}

export async function resetUserPassword(auth: AuthContext, userId: string, body: Record<string, unknown> | null) {
  requireUserManager(auth);
  const current = await getTargetProfile(userId);
  if (!canManageTargetRole(auth.role, current.role)) throw new HttpError(403, "Insufficient permission");
  const password = normalizePassword(body?.password);
  const { error } = await adminAuth.auth.admin.updateUserById(userId, { password });
  if (error) throw new HttpError(400, error.message);
  return { id: userId };
}
```

- [ ] **Step 3: Route the APIs**

Modify `supabase/functions/api/index.ts` imports:

```ts
import {
  createUser,
  getMe,
  listUsers,
  resetUserPassword,
  updateMe,
  updateUser,
} from "./services/users.ts";
```

Add after `resource/action` setup:

```ts
if (resource === "me") {
  if (!ctx.auth) throw new HttpError(401, "Missing authorization token");
  if (ctx.method === "GET") return ok(await getMe(ctx.auth));
  if (ctx.method === "PUT") return ok(await updateMe(ctx.auth, await parseJsonBody(ctx.request)));
}

if (resource === "users") {
  if (!ctx.auth) throw new HttpError(401, "Missing authorization token");
  const userId = ctx.segments[3];
  const userAction = ctx.segments[4];
  if (!userId && ctx.method === "GET") return ok(await listUsers(ctx.auth));
  if (!userId && ctx.method === "POST") return created(await createUser(ctx.auth, await parseJsonBody(ctx.request)));
  if (userId && !userAction && ctx.method === "PUT") return ok(await updateUser(ctx.auth, userId, await parseJsonBody(ctx.request)));
  if (userId && userAction === "reset-password" && ctx.method === "POST") {
    return ok(await resetUserPassword(ctx.auth, userId, await parseJsonBody(ctx.request)));
  }
}
```

- [ ] **Step 4: Run checks**

Run:

```powershell
git diff --check
deno test --allow-env supabase/functions/api --config supabase/functions/api/deno.json
```

Expected: PASS if Deno exists. If unavailable, record blocker.

- [ ] **Step 5: Commit**

```powershell
git add supabase/functions/api/services/users.ts supabase/functions/api/index.ts supabase/functions/api/db.ts
git commit -m "feat: add user management api"
```

---

### Task 5: Frontend Profile And Permission State

**Files:**
- Create: `frontend/src/services/userService.ts`
- Create: `frontend/src/shared/auth/permissions.ts`
- Modify: `frontend/src/shared/auth/AuthProvider.tsx`
- Modify: `frontend/src/shared/auth/useAuth.ts`
- Test: `frontend/src/shared/auth/permissions.test.ts`

- [ ] **Step 1: Add frontend permission helpers**

Create `frontend/src/shared/auth/permissions.ts`:

```ts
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
  email: string;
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
  const permissions = Object.keys(profile.permissions ?? {}).length
    ? profile.permissions
    : DEFAULT_STAFF_PERMISSIONS;
  return permissions[module]?.includes(action) ?? false;
}

export function canManageUsers(profile: UserProfile | null): boolean {
  return profile?.role === "admin" || profile?.role === "manager";
}
```

- [ ] **Step 2: Add permission tests**

Create `frontend/src/shared/auth/permissions.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { hasPermission, type UserProfile } from "./permissions";

function profile(role: UserProfile["role"], permissions = {}): UserProfile {
  return {
    id: "u1",
    email: "user@example.com",
    role,
    full_name: null,
    date_of_birth: null,
    permissions,
  };
}

describe("frontend permissions", () => {
  it("allows manager statistics access", () => {
    expect(hasPermission(profile("manager"), "statistics", "read")).toBe(true);
  });

  it("denies default staff statistics access", () => {
    expect(hasPermission(profile("staff"), "statistics", "read")).toBe(false);
  });

  it("allows staff custom actions only", () => {
    const staff = profile("staff", { inventory: ["read", "import"] });
    expect(hasPermission(staff, "inventory", "import")).toBe(true);
    expect(hasPermission(staff, "inventory", "export")).toBe(false);
  });
});
```

- [ ] **Step 3: Add user service**

Create `frontend/src/services/userService.ts`:

```ts
import { api } from "./api";
import type { PermissionSet, UserProfile } from "../shared/auth/permissions";

export type UserInput = {
  email?: string;
  password?: string;
  fullName?: string | null;
  dateOfBirth?: string | null;
  role?: UserProfile["role"];
  permissions?: PermissionSet;
};

export const userService = {
  me() {
    return api.get<UserProfile>("/me");
  },
  updateMe(input: Pick<UserInput, "fullName" | "dateOfBirth">) {
    return api.put<UserProfile>("/me", input);
  },
  list() {
    return api.get<UserProfile[]>("/users");
  },
  create(input: UserInput) {
    return api.post<UserProfile>("/users", input);
  },
  update(id: string, input: UserInput) {
    return api.put<UserProfile>(`/users/${id}`, input);
  },
  resetPassword(id: string, password: string) {
    return api.post<{ id: string }>(`/users/${id}/reset-password`, { password });
  },
};
```

- [ ] **Step 4: Extend AuthProvider profile loading**

Modify `frontend/src/shared/auth/AuthProvider.tsx` to add `profile`, `refreshProfile`, and call `userService.me()` after session restore/auth changes. Use `null` when logged out and keep `isLoading` true until session and profile are resolved.

Minimal shape:

```ts
profile: UserProfile | null;
refreshProfile(): Promise<void>;
```

- [ ] **Step 5: Run frontend tests**

Run:

```powershell
cd frontend
npm test -- src/shared/auth/permissions.test.ts src/shared/auth/AuthProvider.test.tsx
```

Expected: PASS after updating AuthProvider tests for mocked `userService.me`.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/services/userService.ts frontend/src/shared/auth/permissions.ts frontend/src/shared/auth/permissions.test.ts frontend/src/shared/auth/AuthProvider.tsx frontend/src/shared/auth/useAuth.ts frontend/src/shared/auth/AuthProvider.test.tsx
git commit -m "feat: load profile permissions in frontend auth"
```

---

### Task 6: Self Profile Page

**Files:**
- Create: `frontend/src/pages/ProfilePage.tsx`
- Create: `frontend/src/pages/ProfilePage.test.tsx`
- Modify: `frontend/src/app/routes.tsx`
- Modify: `frontend/src/layouts/AppLayout.tsx`

- [ ] **Step 1: Add age helper inside profile page**

Create `frontend/src/pages/ProfilePage.tsx`:

```tsx
import { KeyRound, Save } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { supabase } from "../shared/auth/supabase";
import { useAuth } from "../shared/auth/useAuth";
import { userService } from "../services/userService";

export function calculateAge(dateOfBirth: string | null, today = new Date()): number | null {
  if (!dateOfBirth) return null;
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  let age = today.getFullYear() - birth.getFullYear();
  const monthDelta = today.getMonth() - birth.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(profile?.date_of_birth ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const age = useMemo(() => calculateAge(dateOfBirth || null), [dateOfBirth]);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setError(null);
    await userService.updateMe({ fullName, dateOfBirth: dateOfBirth || null });
    await refreshProfile();
    setMessage("Đã lưu hồ sơ");
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Mật khẩu phải có ít nhất 6 ký tự");
      return;
    }
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp");
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPassword("");
    setConfirmPassword("");
    setMessage("Đã đổi mật khẩu");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Hồ sơ cá nhân</h1>
        <p className="text-sm text-muted">Cập nhật thông tin cá nhân và mật khẩu</p>
      </div>
      {message && <p className="text-sm text-green-700">{message}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <form className="bg-white border border-divider rounded-lg p-5 space-y-4" onSubmit={saveProfile}>
        <label className="block text-sm font-medium">
          Email
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2 bg-canvas" readOnly value={profile?.email ?? ""} />
        </label>
        <label className="block text-sm font-medium">
          Vai trò
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2 bg-canvas" readOnly value={profile?.role ?? ""} />
        </label>
        <label className="block text-sm font-medium">
          Họ và tên
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2" value={fullName} onChange={(event) => setFullName(event.target.value)} />
        </label>
        <label className="block text-sm font-medium">
          Ngày sinh
          <input className="mt-1 w-full rounded-md border border-divider px-3 py-2" type="date" value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} />
        </label>
        <p className="text-sm text-muted">Tuổi: {age ?? "Chưa có ngày sinh"}</p>
        <button className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white" type="submit">
          <Save size={16} />
          Lưu hồ sơ
        </button>
      </form>
      <form className="bg-white border border-divider rounded-lg p-5 space-y-4" onSubmit={changePassword}>
        <h2 className="text-lg font-semibold">Đổi mật khẩu</h2>
        <input className="w-full rounded-md border border-divider px-3 py-2" placeholder="Mật khẩu mới" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        <input className="w-full rounded-md border border-divider px-3 py-2" placeholder="Nhập lại mật khẩu mới" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        <button className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white" type="submit">
          <KeyRound size={16} />
          Đổi mật khẩu
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Add profile route**

Modify `frontend/src/app/routes.tsx` to import and add protected `/profile`.

- [ ] **Step 3: Make user button open profile**

Modify `frontend/src/layouts/AppLayout.tsx` user avatar button:

```tsx
<button
  aria-label="Hồ sơ cá nhân"
  className="w-8 h-8 md:w-9 md:h-9 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-white font-medium text-sm shadow-md"
  onClick={() => navigate("/profile")}
  title={email}
  type="button"
>
  {initials}
</button>
```

- [ ] **Step 4: Add profile tests**

Create `frontend/src/pages/ProfilePage.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { calculateAge } from "./ProfilePage";

describe("calculateAge", () => {
  it("calculates age after birthday", () => {
    expect(calculateAge("2000-01-10", new Date("2026-07-02T00:00:00"))).toBe(26);
  });

  it("calculates age before birthday", () => {
    expect(calculateAge("2000-12-10", new Date("2026-07-02T00:00:00"))).toBe(25);
  });
});
```

- [ ] **Step 5: Run tests**

Run:

```powershell
cd frontend
npm test -- src/pages/ProfilePage.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/pages/ProfilePage.tsx frontend/src/pages/ProfilePage.test.tsx frontend/src/app/routes.tsx frontend/src/layouts/AppLayout.tsx
git commit -m "feat: add self profile page"
```

---

### Task 7: User Management Page

**Files:**
- Create: `frontend/src/pages/UsersPage.tsx`
- Create: `frontend/src/pages/UsersPage.test.tsx`
- Modify: `frontend/src/app/routes.tsx`
- Modify: `frontend/src/routes/routes.ts`

- [ ] **Step 1: Create permission option constants**

Create `frontend/src/pages/UsersPage.tsx` with exported helpers:

```tsx
import { FormEvent, useEffect, useState } from "react";
import { KeyRound, Plus, Save } from "lucide-react";
import { userService, type UserInput } from "../services/userService";
import { canManageUsers, type AppRole, type PermissionSet, type UserProfile } from "../shared/auth/permissions";
import { useAuth } from "../shared/auth/useAuth";

export const BUSINESS_PERMISSION_OPTIONS = [
  ["catalog", "read", "Xem sản phẩm"],
  ["catalog", "create", "Tạo sản phẩm"],
  ["catalog", "update", "Sửa sản phẩm"],
  ["catalog", "delete", "Xóa sản phẩm"],
  ["inventory", "read", "Xem kho"],
  ["inventory", "import", "Nhập kho"],
  ["inventory", "export", "Xuất kho"],
  ["inventory", "delete", "Xóa giao dịch kho"],
  ["orders", "read", "Xem đơn hàng"],
  ["orders", "create", "Tạo đơn hàng"],
  ["orders", "update", "Sửa đơn hàng"],
  ["orders", "delete", "Xóa đơn hàng"],
  ["orders", "update_status", "Cập nhật trạng thái đơn"],
  ["orders", "restore_stock", "Hoàn kho"],
  ["shipping", "read", "Xem đơn vị giao hàng"],
  ["shipping", "create", "Tạo đơn vị giao hàng"],
  ["shipping", "update", "Sửa đơn vị giao hàng"],
  ["shipping", "delete", "Xóa đơn vị giao hàng"],
  ["sales", "read", "Xem bán hàng cũ"],
  ["sales", "create", "Tạo bán hàng cũ"],
  ["sales", "update", "Sửa bán hàng cũ"],
  ["sales", "delete", "Xóa bán hàng cũ"],
  ["statistics", "read", "Xem tổng quan"],
] as const;

export function canSelectRole(actorRole: AppRole, targetRole: AppRole) {
  if (targetRole === "admin") return false;
  return actorRole === "admin" || actorRole === "manager";
}

export function UsersPage() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canManageUsers(profile)) return;
    userService.list().then(setUsers).catch((caught) => setError(caught instanceof Error ? caught.message : "Không tải được người dùng"));
  }, [profile]);

  if (!canManageUsers(profile)) return <p>Không có quyền truy cập</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Quản lý người dùng</h1>
        <p className="text-sm text-muted">Tạo tài khoản, phân quyền và reset mật khẩu</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <section className="bg-white border border-divider rounded-lg p-5">
        <h2 className="text-lg font-semibold mb-4">Danh sách người dùng</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Vai trò</th>
                <th className="py-2 pr-4">Họ tên</th>
                <th className="py-2 pr-4">Ngày sinh</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-divider">
                  <td className="py-2 pr-4">{user.email}</td>
                  <td className="py-2 pr-4">{user.role}</td>
                  <td className="py-2 pr-4">{user.full_name ?? "-"}</td>
                  <td className="py-2 pr-4">{user.date_of_birth ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
```

- [ ] **Step 2: Add create, edit, permission, and reset controls**

Extend `UsersPage.tsx` in the same file:

- Add a "Tạo người dùng" form with email, temporary password, full name, date of birth, role selector limited to `manager` and `staff`, and permission checkboxes.
- Add an edit section for selected users with full name, date of birth, role selector limited to `manager` and `staff`, and permission checkboxes.
- Add a reset-password section with a new temporary password field.
- Use `userService.create`, `userService.update`, and `userService.resetPassword`.
- After every successful create/update/reset, reload `userService.list()`.
- Do not expose `admin` as a role option.
- Do not allow staff access to this page.

Use these Vietnamese button labels:

- `Tạo người dùng`
- `Lưu phân quyền`
- `Reset mật khẩu`
- `Chọn người dùng`

- [ ] **Step 3: Add role helper tests**

Create `frontend/src/pages/UsersPage.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { canSelectRole } from "./UsersPage";

describe("canSelectRole", () => {
  it("lets manager select manager and staff", () => {
    expect(canSelectRole("manager", "manager")).toBe(true);
    expect(canSelectRole("manager", "staff")).toBe(true);
  });

  it("prevents selecting admin", () => {
    expect(canSelectRole("manager", "admin")).toBe(false);
    expect(canSelectRole("admin", "admin")).toBe(false);
  });
});
```

- [ ] **Step 4: Add users route and nav metadata**

Modify `frontend/src/app/routes.tsx` to route `/users` for authenticated users. The page itself displays permission error if not manager/admin.

Modify `frontend/src/routes/routes.ts` to include:

```ts
{ path: "/users", label: "Người dùng", icon: Users, element: UsersPage, module: "users", action: "read" }
```

Also add permission metadata to existing routes.

- [ ] **Step 5: Run tests**

Run:

```powershell
cd frontend
npm test -- src/pages/UsersPage.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/pages/UsersPage.tsx frontend/src/pages/UsersPage.test.tsx frontend/src/app/routes.tsx frontend/src/routes/routes.ts
git commit -m "feat: add user management page"
```

---

### Task 8: Responsive Header Navigation And Vietnamese Labels

**Files:**
- Modify: `frontend/src/layouts/AppLayout.tsx`
- Modify: `frontend/src/routes/routes.ts`
- Modify: visible labels in existing pages/components
- Test: `frontend/src/layouts/AppLayout.test.tsx`

- [ ] **Step 1: Update route labels**

Modify `frontend/src/routes/routes.ts` labels:

```ts
export const routes: AppRoute[] = [
  { path: "/dashboard", label: "Tổng quan", icon: BarChart3, element: DashboardPage, module: "statistics", action: "read" },
  { path: "/sales", label: "Sản phẩm", icon: PackageSearch, element: CatalogPage, module: "catalog", action: "read" },
  { path: "/inventory", label: "Kho", icon: Boxes, element: InventoryPage, module: "inventory", action: "read" },
  { path: "/orders", label: "Đơn hàng", icon: ShoppingCart, element: OrdersPage, module: "orders", action: "read" },
  { path: "/shipping-providers", label: "Đơn vị giao hàng", icon: Truck, element: ShippingProvidersPage, module: "shipping", action: "read" },
  { path: "/users", label: "Người dùng", icon: Users, element: UsersPage, module: "users", action: "read" },
];
```

- [ ] **Step 2: Replace AppLayout sidebar/bottom nav with header nav**

Modify `frontend/src/layouts/AppLayout.tsx`:

- Remove fixed left sidebar.
- Remove fixed bottom mobile navigation.
- Add desktop horizontal nav inside header.
- Add mobile menu button with `Menu` and `X` icons.
- Filter visible routes by `hasPermission(profile, route.module, route.action)`.
- Keep `/profile` accessible from top-right user button.
- Keep logout action on the right.
- Main content uses `pt-[calc(72px+env(safe-area-inset-top))]` and no `md:ml-[256px]`.

Core structure:

```tsx
<header className="fixed top-0 left-0 right-0 h-[calc(60px+env(safe-area-inset-top))] md:h-[72px] pt-safe bg-white border-b border-divider shadow-sm z-50 flex items-center justify-between px-4 md:px-6">
  <div className="flex items-center gap-3">{brand}</div>
  <nav className="hidden lg:flex items-center gap-1">{desktopLinks}</nav>
  <div className="flex items-center gap-2">{actions}</div>
</header>
{mobileOpen && (
  <div className="fixed top-[calc(60px+env(safe-area-inset-top))] left-0 right-0 z-40 bg-white border-b border-divider lg:hidden">
    <nav className="p-3 grid gap-1">{mobileLinks}</nav>
  </div>
)}
<main className="flex-1 w-full pt-[calc(60px+env(safe-area-inset-top))] md:pt-[72px]">
  <div className="p-4 md:p-8 max-w-7xl mx-auto w-full">{children}</div>
</main>
```

- [ ] **Step 3: Vietnamese visible text pass**

Use `rg` to find obvious remaining labels:

```powershell
rg -n "Dashboard|Top sản phẩm|Dang xuat|Login|Logout|Register|Quan ly|Don vi|Đơn vi|Self Profile|User Management" frontend/src
```

Replace visible UI text with Vietnamese with accents:

- `Dashboard` -> `Tổng quan`
- `Top sản phẩm` -> `Sản phẩm bán chạy`
- `Dang xuat` -> `Đăng xuất`
- `Login` -> `Đăng nhập`
- `Logout` -> `Đăng xuất`
- `Register` -> remove public route/page references
- `Đơn vi giao hàng` -> `Đơn vị giao hàng`
- `Quan ly ban hang` -> `Quản lý bán hàng`

- [ ] **Step 4: Add responsive layout test**

Create `frontend/src/layouts/AppLayout.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppLayout } from "./AppLayout";

vi.mock("../shared/auth/useAuth", () => ({
  useAuth: () => ({
    user: { email: "manager@example.com" },
    profile: { id: "u1", email: "manager@example.com", role: "manager", full_name: null, date_of_birth: null, permissions: {} },
    logout: vi.fn(),
  }),
}));

describe("AppLayout", () => {
  it("renders Vietnamese header navigation and no complementary sidebar", () => {
    render(
      <MemoryRouter>
        <AppLayout activePath="/dashboard">
          <div>Nội dung</div>
        </AppLayout>
      </MemoryRouter>,
    );

    expect(screen.getByText("Tổng quan")).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("opens profile from user button", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AppLayout activePath="/dashboard">
          <div>Nội dung</div>
        </AppLayout>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /hồ sơ/i }));
    expect(window.location.pathname).toBe("/");
  });
});
```

If the navigation assertion cannot inspect route navigation in MemoryRouter, assert the button has accessible name `Hồ sơ cá nhân` and that it exists.

- [ ] **Step 5: Run tests and build**

Run:

```powershell
cd frontend
npm test -- src/layouts/AppLayout.test.tsx
npm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/layouts/AppLayout.tsx frontend/src/routes/routes.ts frontend/src/layouts/AppLayout.test.tsx frontend/src
git commit -m "feat: move navigation to responsive header"
```

---

### Task 9: Remove Public Register Flow

**Files:**
- Modify: `frontend/src/app/routes.tsx`
- Modify: `frontend/src/pages/LoginPage.tsx`
- Delete or leave unused: `frontend/src/pages/RegisterPage.tsx`
- Modify: `README.md`, `BUILD_AND_DEPLOY.md`

- [ ] **Step 1: Remove register route**

Modify `frontend/src/app/routes.tsx`:

- Remove `RegisterPage` import.
- Remove `<Route element={<RegisterPage />} path="/register" />`.

- [ ] **Step 2: Remove register link from login**

Modify `frontend/src/pages/LoginPage.tsx`:

- Remove "Chưa có tài khoản? Đăng ký" link.
- Add a short internal-app note:

```tsx
<p className="text-center text-sm text-muted">
  Tài khoản do quản trị viên hoặc quản lý cấp.
</p>
```

- [ ] **Step 3: Remove register page file if unused**

Run:

```powershell
rg -n "RegisterPage|/register" frontend/src
```

If no imports remain, delete `frontend/src/pages/RegisterPage.tsx`.

- [ ] **Step 4: Update docs**

Update docs to state:

- Public signup is disabled in Supabase.
- Users are created from `/users`.
- Email confirmation is not required for internal create-user flow.

- [ ] **Step 5: Run tests/build**

Run:

```powershell
cd frontend
npm test
npm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/app/routes.tsx frontend/src/pages/LoginPage.tsx README.md BUILD_AND_DEPLOY.md
git add -u frontend/src/pages/RegisterPage.tsx
git commit -m "feat: remove public registration flow"
```

---

### Task 10: Documentation And Deployment Checklist

**Files:**
- Modify: `README.md`
- Modify: `BUILD_AND_DEPLOY.md`
- Modify: `docs/API_MAPPING.md`
- Modify: `docs/DATABASE_MAPPING.md`
- Modify: `docs/BUSINESS_RULES_MAPPING.md`
- Modify: `docs/TODO_UNKNOWNS.md`

- [ ] **Step 1: Update API docs**

Document:

```text
GET /api/v1/me
PUT /api/v1/me
GET /api/v1/users
POST /api/v1/users
PUT /api/v1/users/:id
POST /api/v1/users/:id/reset-password
```

- [ ] **Step 2: Update deploy checklist**

Add production checks:

```text
Supabase Authentication -> Providers -> Email -> Allow new users to sign up = OFF
```

Add smoke tests:

1. Admin logs in.
2. Admin creates manager.
3. Manager creates staff.
4. Staff cannot open dashboard.
5. Staff can manage orders.
6. Manager resets staff password.
7. User opens Hồ sơ cá nhân from avatar button.
8. Header navigation works on desktop and mobile widths.

- [ ] **Step 3: Run stale-label grep**

Run:

```powershell
rg -n "Dashboard|Top sản phẩm|Dang xuat|Login|Logout|Register|Quan ly|Don vi|Đơn vi|Self Profile|User Management" README.md BUILD_AND_DEPLOY.md docs frontend/src
```

Expected: no visible UI/deploy docs stale labels remain except historical specs/plans if searched broadly.

- [ ] **Step 4: Commit**

```powershell
git add README.md BUILD_AND_DEPLOY.md docs/API_MAPPING.md docs/DATABASE_MAPPING.md docs/BUSINESS_RULES_MAPPING.md docs/TODO_UNKNOWNS.md
git commit -m "docs: document role permission management"
```

---

### Task 11: Final Verification

**Files:**
- No new files unless verification finds issues.

- [ ] **Step 1: Frontend test**

Run:

```powershell
cd frontend
npm test
```

Expected: PASS.

- [ ] **Step 2: Frontend build**

Run:

```powershell
cd frontend
npm run build
```

Expected: PASS.

- [ ] **Step 3: Deno tests**

Run:

```powershell
deno test --allow-env supabase/functions/api --config supabase/functions/api/deno.json
```

Expected: PASS if Deno exists.

- [ ] **Step 4: Supabase local reset**

Run:

```powershell
npx supabase db reset
```

Expected: PASS if Docker/Supabase local stack is available.

- [ ] **Step 5: Function smoke**

Run:

```powershell
npx supabase functions serve api --no-verify-jwt
```

In another terminal:

```powershell
curl.exe -i http://127.0.0.1:54321/functions/v1/api/health
curl.exe -i http://127.0.0.1:54321/functions/v1/api/api/v1/product-categories
```

Expected:

- Health returns `200`.
- Business API without token returns `401`.

- [ ] **Step 6: Manual UI smoke**

Run:

```powershell
cd frontend
npm run dev
```

Check:

- Header navigation is horizontal on desktop.
- No left sidebar exists.
- Mobile width shows header menu.
- User avatar opens `Hồ sơ cá nhân`.
- Visible labels are Vietnamese with accents.
- Staff default cannot see `Tổng quan` or `Người dùng`.

- [ ] **Step 7: Commit fixes if needed**

If verification required changes:

```powershell
git add <changed-files>
git commit -m "chore: stabilize role permission verification"
```

If no files changed, do not create an empty commit.
