# Role Permissions And User Management Design

## Context

The app now uses Supabase Auth, `user_profiles`, and an Edge Function auth gate for `/api/v1/*`. The first secured phase used `admin` and `staff`, public registration, and default signup role `admin` to bootstrap the first account.

That bootstrap phase is no longer safe for production because anyone with the web URL can register. The next phase must close public signup, add a `manager` role, support per-user permissions, and provide internal account management without relying on Supabase email verification.

## Immediate Production Action

Disable public signup in Supabase Dashboard:

```text
Authentication -> Providers -> Email -> Allow new users to sign up = OFF
```

This must be done before or together with the app change that removes `/register`.

## Goals

- Remove public registration from the frontend.
- Add roles: `admin`, `manager`, `staff`.
- Keep admin accounts controlled manually or by existing admin-only operations.
- Let `admin` manage `manager` and `staff`.
- Let `manager` manage `manager` and `staff`.
- Prevent `manager` and `staff` from creating, editing, or resetting `admin`.
- Add detailed per-user permissions for business modules.
- Add a User Management screen for `admin` and `manager`.
- Add a Self Profile screen for every signed-in user.
- Let users update their own profile and password.
- Let `admin` and `manager` reset passwords for permitted target users.
- Enforce permissions in the Edge Function, not only in the frontend.

## Non-Goals

- No public signup.
- No email verification requirement for internal account creation in this phase.
- No email change flow in this phase.
- No admin creation from the app.
- No tenant, branch, warehouse, or company scope.
- No full audit log in this phase.
- No invite email flow in this phase.

## Roles

### Admin

Admin has full system access.

Admin can:

- Use every business module and action.
- Create `manager` and `staff`.
- Update `manager` and `staff` roles and permissions.
- Reset password for `manager` and `staff`.
- View all user profiles.

Admin cannot from the app:

- Create another `admin`.
- Change another user to `admin`.
- Reset another `admin` password.

Admin accounts are created manually in Supabase/DB or retained from existing bootstrap accounts.

### Manager

Manager has full business access by default.

Manager can:

- Use every business module and action.
- Create `manager` and `staff`.
- Update `manager` and `staff` permissions.
- Reset password for `manager` and `staff`.
- View all non-admin user profiles.

Manager cannot:

- Create `admin`.
- Promote anyone to `admin`.
- Edit `admin` profile, role, or permissions.
- Reset an `admin` password.

### Staff

Staff has only the permissions assigned in `user_profiles.permissions`.

Default staff permissions:

```json
{
  "catalog": ["read"],
  "orders": ["read", "create", "update", "update_status"],
  "inventory": ["read"],
  "shipping": ["read"]
}
```

Default staff does not have:

- Dashboard/statistics access.
- Catalog create/update/delete.
- Inventory import/export/delete.
- Shipping provider create/update/delete.
- Legacy sales access.
- User management access.

## Permission Model

Add `permissions jsonb not null default '{}'` to `user_profiles`.

Permissions are stored by module and action:

```json
{
  "catalog": ["read", "create", "update", "delete"],
  "inventory": ["read", "import", "export", "delete"],
  "orders": ["read", "create", "update", "delete", "update_status", "restore_stock"],
  "shipping": ["read", "create", "update", "delete"],
  "sales": ["read", "create", "update", "delete"],
  "statistics": ["read"],
  "users": ["read", "create", "update", "reset_password"]
}
```

Role shortcuts:

- `admin`: all permissions, with the admin-management restrictions above.
- `manager`: all business permissions plus non-admin user management.
- `staff`: explicit `permissions` only.

If a staff user's `permissions` is empty, the backend uses the default staff permissions.

Manager and admin can grant any business module/action to `staff`. They can also grant all business permissions to a staff user by selecting every business action, but the staff user still does not get user management unless explicitly allowed by policy. In this phase, staff cannot receive `users.*` permissions.

## User Profile Data

Extend `user_profiles`:

```sql
alter type app_role add value 'manager';

alter table user_profiles
add column full_name text,
add column date_of_birth date,
add column permissions jsonb not null default '{}'::jsonb;
```

Use `date_of_birth`, not `age`. The frontend computes and renders age from the birth date.

Validation:

- `full_name`: optional text, trimmed, max 120 characters.
- `date_of_birth`: optional date.
- Birth date cannot be in the future.
- Rendered age is computed from today's date and `date_of_birth`.
- Password is never stored in `user_profiles`.

Existing bootstrap admin profile remains `admin`.

New internal users default to:

- `role = 'staff'`
- default staff permissions unless caller explicitly chooses role/permissions.

## Self Profile

Every authenticated user can access `/profile`.

The profile entry point is the user button/avatar in the top-right header. Clicking that user button opens the self-profile screen or a small account menu with "Hồ sơ" as the primary action. The app should not require a sidebar item for self profile.

Fields shown:

- Email
- Role
- Full name
- Date of birth
- Computed age
- Password change form

User can update:

- `full_name`
- `date_of_birth`
- own password

User cannot update:

- email
- role
- permissions

Self profile API:

```text
GET /api/v1/me
PUT /api/v1/me
```

`PUT /me` accepts only:

```json
{
  "fullName": "Nguyen Van A",
  "dateOfBirth": "1995-04-20"
}
```

Self password change uses Supabase client auth:

```ts
supabase.auth.updateUser({ password: newPassword })
```

The UI must ask for:

- new password
- confirm new password

It must not display the existing password.

## User Management

Add route:

```text
/users
```

Visible to:

- `admin`
- `manager`

Hidden from:

- `staff`

User management screen capabilities:

- List users.
- Create user.
- Edit full name and date of birth.
- Edit role for permitted target roles.
- Edit permissions for `manager` and `staff` according to caller rules.
- Reset password for permitted target users.

### Create User

Endpoint:

```text
POST /api/v1/users
```

Payload:

```json
{
  "email": "staff@example.com",
  "password": "temporary-password",
  "fullName": "Staff Name",
  "dateOfBirth": "1998-01-31",
  "role": "staff",
  "permissions": {
    "orders": ["read", "create", "update", "update_status"],
    "inventory": ["read"],
    "shipping": ["read"],
    "catalog": ["read"]
  }
}
```

Backend behavior:

- Validate caller role.
- Validate target role.
- Validate permissions.
- Use Supabase Admin API server-side only:

```ts
supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: {}
})
```

- Insert or update `user_profiles` with role, profile fields, and permissions.

Frontend never receives or uses the service role key.

### Update User

Endpoint:

```text
PUT /api/v1/users/:id
```

Allowed changes:

- `fullName`
- `dateOfBirth`
- `role`
- `permissions`

Rules:

- `admin` can update `manager` and `staff`.
- `manager` can update `manager` and `staff`.
- Neither can update `admin` through the app.
- Staff cannot update other users.
- No caller can set target role to `admin` through the app.

### Reset Password

Endpoint:

```text
POST /api/v1/users/:id/reset-password
```

Payload:

```json
{
  "password": "new-temporary-password"
}
```

Rules:

- `admin` can reset password for `manager` and `staff`.
- `manager` can reset password for `manager` and `staff`.
- No one can reset `admin` password through User Management.
- Users can change their own password from `/profile`.

Backend uses Supabase Admin API server-side:

```ts
supabase.auth.admin.updateUserById(userId, { password })
```

No Supabase email verification or reset email is required for this manual reset flow.

## Business Permission Enforcement

The Edge Function maps every business endpoint to a permission.

### Catalog

```text
GET    /product-categories      -> catalog.read
POST   /product-categories      -> catalog.create
PUT    /product-categories/:id  -> catalog.update
DELETE /product-categories/:id  -> catalog.delete

GET    /products                -> catalog.read
GET    /products/:id            -> catalog.read
POST   /products                -> catalog.create
PUT    /products/:id            -> catalog.update
DELETE /products/:id            -> catalog.delete
```

### Inventory

```text
GET    /inventory/transactions              -> inventory.read
GET    /inventory/summary                   -> inventory.read
GET    /inventory/import-options            -> inventory.read
POST   /inventory/imports                   -> inventory.import
POST   /inventory/exports                   -> inventory.export
DELETE /inventory/transactions/:id          -> inventory.delete
```

### Orders

```text
GET    /orders                    -> orders.read
GET    /orders/:id                -> orders.read
POST   /orders                    -> orders.create
PUT    /orders/:id                -> orders.update
DELETE /orders/:id                -> orders.delete
PATCH  /orders/:id/status         -> orders.update_status
POST   /orders/:id/restore-stock  -> orders.restore_stock
```

### Shipping

```text
GET    /shipping-providers      -> shipping.read
GET    /shipping-providers/:id  -> shipping.read
POST   /shipping-providers      -> shipping.create
PUT    /shipping-providers/:id  -> shipping.update
DELETE /shipping-providers/:id  -> shipping.delete
```

### Statistics

```text
GET /statistics/business-summary -> statistics.read
```

Default staff does not have `statistics.read`.

### Legacy Sales

```text
GET    /sales      -> sales.read
POST   /sales      -> sales.create
PUT    /sales/:id  -> sales.update
DELETE /sales/:id  -> sales.delete
```

Default staff does not have `sales.*`.

## Frontend Access Rules

The frontend hides routes and controls based on the authenticated profile:

- `/dashboard`: requires `statistics.read` or `admin`/`manager`.
- `/sales`: requires `catalog.read`.
- `/inventory`: requires `inventory.read`.
- `/orders`: requires `orders.read`.
- `/shipping-providers`: requires `shipping.read`.
- `/users`: requires `admin` or `manager`.
- `/profile`: any authenticated user.

Hiding UI is not the permission boundary. Edge Function checks remain authoritative.

Buttons are hidden/disabled by action:

- Create product: `catalog.create`.
- Delete product/category: `catalog.delete`.
- Import stock: `inventory.import`.
- Export stock: `inventory.export`.
- Delete inventory transaction: `inventory.delete`.
- Create order: `orders.create`.
- Update order status: `orders.update_status`.
- Restore stock: `orders.restore_stock`.
- Create/update/delete shipping provider: matching `shipping.*`.

## Navigation And Language

The current left sidebar navigation should be removed. Primary navigation moves into the fixed top header.

Header layout:

- Left: logo and product name.
- Center or left-after-brand: horizontal module navigation.
- Right: notifications icon, user button/avatar, and logout action.

Navigation labels:

| Route | Label |
|---|---|
| `/dashboard` | `Tổng quan` |
| `/sales` | `Sản phẩm` |
| `/inventory` | `Kho` |
| `/orders` | `Đơn hàng` |
| `/shipping-providers` | `Đơn vị giao hàng` |
| `/users` | `Người dùng` |

Responsive behavior:

- Desktop uses a horizontal header menu.
- Mobile can collapse the module navigation into a menu button in the header.
- There is no left sidebar on desktop or mobile.
- Existing bottom mobile navigation may be removed or replaced by the header menu for consistency.

The top-right user button:

- Shows initials or user avatar.
- Opens `/profile` directly, or opens an account menu with `Hồ sơ` and `Đăng xuất`.
- Must remain visible for every authenticated role.

Language rules:

- All visible app labels must be Vietnamese with accents.
- Existing English labels such as `Dashboard`, `Top sản phẩm`, and mixed labels must be replaced.
- Existing Vietnamese without accents must be corrected.
- Technical identifiers in code, API paths, and permission keys stay English.

Required label replacements include:

| Current | New |
|---|---|
| `Dashboard` | `Tổng quan` |
| `Top sản phẩm` | `Sản phẩm bán chạy` |
| `Đơn vi giao hàng` | `Đơn vị giao hàng` |
| `Quan ly ban hang` | `Quản lý bán hàng` |
| `User Management` | `Quản lý người dùng` |
| `Self Profile` | `Hồ sơ cá nhân` |
| `Logout` | `Đăng xuất` |
| `Login` | `Đăng nhập` |
| `Register` | not shown; public registration is removed |

## Signup And Email Confirmation Policy

Public signup remains disabled.

Because accounts are created by `admin` or `manager`, email confirmation is not required for the internal create-user flow. The backend creates users with `email_confirm: true`.

Risks accepted in this phase:

- Admin/manager must type the correct email.
- The system does not prove that the employee owns the email.
- Manual password reset relies on internal process.

Risk mitigations:

- No public signup.
- No admin creation in app.
- Service role key stays server-side.
- Password reset is role-gated.

## API Response And Errors

Keep existing `ApiResponse` wrapper.

Use:

- `401` for missing/invalid token.
- `403` for insufficient role or permission.
- `400` for invalid user/profile/password payload.
- `404` for missing target user.
- `409` for duplicate email or conflicting user state.

Examples:

```json
{
  "success": false,
  "message": "Insufficient permission",
  "data": null,
  "timestamp": "2026-07-02T00:00:00.000Z"
}
```

## Testing

Backend tests:

- Permission resolver grants all business permissions to admin.
- Permission resolver grants all business permissions to manager.
- Default staff permissions allow order management and read-only catalog/inventory/shipping.
- Default staff permissions deny statistics and sales.
- Staff custom permissions allow only assigned actions.
- Manager can create manager and staff.
- Manager cannot create or edit admin.
- Admin cannot create admin through app.
- Reset password rejects admin target.
- `/api/v1/me` cannot update role or permissions.

Frontend tests:

- Staff default does not see dashboard or users route.
- Staff default sees orders, inventory, shipping, and catalog read routes.
- Manager sees users route.
- Self profile renders email, role, date of birth, and computed age.
- Password form validates matching password fields.
- User management role selector prevents admin target role.

Manual smoke tests:

1. Confirm public `/register` no longer exists.
2. Confirm Supabase public signup is disabled.
3. Admin creates a manager.
4. Manager logs in and creates a staff user.
5. Staff logs in and sees only allowed routes.
6. Staff cannot call dashboard/statistics API directly.
7. Manager resets staff password.
8. Staff logs in with reset password.
9. Staff changes own password from `/profile`.

## Rollout Plan

1. Deploy migration adding `manager`, profile fields, and permissions.
2. Deploy Edge Function permission enforcement and user management APIs.
3. Deploy frontend removing register and adding `/profile` and `/users`.
4. In Supabase Dashboard, confirm public signup is disabled.
5. Verify existing admin profile is still `admin`.
6. Create manager/staff test accounts from the app.
7. Test staff direct API calls for denied modules.

## Open Future Work

- Invite email flow.
- Email change flow.
- Force password change on first login.
- Disable/suspend user instead of delete.
- Audit log for user management and password resets.
- More granular dashboard views for staff.
