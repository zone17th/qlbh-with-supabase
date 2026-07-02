# Auth And RLS Design

## Context

Supabase is warning that public tables can be accessed without Row Level Security. The current rebuild intentionally preserved the source system's `permitAll` behavior:

- `supabase/config.toml` has Auth disabled locally and `functions.api.verify_jwt = false`.
- `supabase/policies/permit_all.sql` enables RLS with `using (true)` policies.
- `supabase/functions/api/db.ts` uses the service role key server-side.
- `frontend/src/services/api.ts` calls the Edge Function without a user session token.
- The active React app is under `frontend/`; `andr-app` is a Capacitor shell and is not the first implementation target.

The new security model must keep existing business APIs and validation behavior, while requiring a signed-in user before any business data can be read or changed.

## Decision

Use Supabase Auth, keep the Edge Function as the business API, and add a small role profile table.

Roles are `admin` and `staff`. For the first phase, every new signup becomes `admin` automatically so the existing operator flow is not blocked. The `staff` role still exists in the model so a later user-management screen can downgrade users without changing the schema.

## Goals

- Add register, login, logout, and persisted session handling.
- Require authentication for every `/api/v1/*` business endpoint.
- Keep `/health` public.
- Add role checks at the Edge Function boundary before service-role database access.
- Enable RLS on business tables and remove public permit-all policies.
- Preserve current API response shape and existing business rules.
- Keep the first implementation small enough to ship safely.

## Non-Goals

- No company, branch, warehouse, or tenant data scope in this phase.
- No invite-only signup in this phase.
- No password reset or email confirmation flow unless Supabase project settings already enforce it.
- No new Android-specific auth implementation until the `frontend` flow is verified.
- No direct frontend reads from Supabase business tables.

## Data Model

Add:

```sql
create type app_role as enum ('admin', 'staff');

create table user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role app_role not null default 'admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

Add a trigger on `auth.users` that inserts a matching `user_profiles` row with `role = 'admin'`. This is deliberately permissive for phase one.

Existing business tables remain structurally unchanged.

## RLS Policies

Enable RLS on:

- `user_profiles`
- `product_categories`
- `products`
- `product_variants`
- `inventory_transactions`
- `sales_orders`
- `sales_order_items`
- `sales_order_extra_costs`
- `sales_order_shipping_history`
- `shipping_providers`
- `shipping_provider_shippers`
- `sale_records`

Business-table policy for phase one:

```sql
using (auth.role() = 'authenticated')
with check (auth.role() = 'authenticated')
```

Profile policies:

- A user can read their own profile.
- Admin can read all profiles.
- Admin can update user roles.
- Inserts are handled by the signup trigger.

The old `permit_all` policy file should be replaced or made clearly obsolete so it is not applied to production again.

## Backend Auth Flow

The frontend sends:

```text
Authorization: Bearer <supabase_access_token>
```

The Edge Function:

1. Allows `OPTIONS` preflight.
2. Allows `GET /health` without auth.
3. Extracts and validates the bearer token using Supabase Auth.
4. Loads the user's profile and role.
5. Rejects missing/invalid token with the existing JSON error wrapper and HTTP `401`.
6. Rejects insufficient role with HTTP `403`.
7. Calls the existing service handlers only after auth succeeds.

The Edge Function may continue using `SUPABASE_SERVICE_ROLE_KEY` for business queries because the auth gate happens before any service code runs. This avoids rewriting the current business services while still preventing public access.

Because service-role queries bypass RLS, the API auth gate is the permission boundary for the Edge Function. RLS is still required as database defense-in-depth and to prevent direct anonymous table access.

## Permission Matrix

| Capability | admin | staff |
|---|---:|---:|
| Dashboard and statistics | yes | yes |
| Catalog CRUD | yes | yes |
| Inventory import, export, list | yes | yes |
| Orders CRUD, status changes, restore stock | yes | yes |
| Shipping provider CRUD | yes | yes |
| Legacy sales CRUD | yes | yes |
| Read all user profiles | yes | no |
| Change user roles | yes | no |

For phase one, `staff` has the same business permissions as `admin`. The only role difference is user/profile management. This keeps the first release simple while leaving room for stricter staff rules later.

## Frontend Flow

Add Supabase client configuration:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- keep `VITE_API_BASE_URL`

Add routes:

- `/login`
- `/register`

Protected app routes:

- `/dashboard`
- `/sales`
- `/inventory`
- `/orders`
- `/shipping-providers`

App behavior:

- On load, restore Supabase session.
- If no session, redirect protected routes to `/login`.
- Register creates a Supabase Auth user; the profile trigger makes them `admin`.
- Login stores the session through Supabase JS.
- Logout signs out, clears query cache, and redirects to `/login`.
- API requests attach the current access token.
- API `401` clears stale session and redirects to `/login`.
- API `403` shows the API error message without logging the user out.

## API Client Changes

`frontend/src/services/api.ts` should get the current access token before business requests and attach it as `Authorization`.

For GET requests, do not send `Content-Type: application/json` unless a body exists. This avoids unnecessary CORS preflight noise. POST/PUT/PATCH keep JSON headers.

## Deployment Changes

Supabase:

- Enable Auth in the hosted project.
- Enable Auth in local `supabase/config.toml` for local auth testing.
- Apply the new auth/RLS migration.
- Do not apply `supabase/policies/permit_all.sql`.
- Keep `functions.api.verify_jwt = false` for this multi-route function so `/health` can stay public and CORS preflight can pass.
- Implement custom JWT verification inside the function for every `/api/v1/*` route.

Frontend:

- Add `VITE_SUPABASE_URL`.
- Add `VITE_SUPABASE_ANON_KEY`.
- Keep `VITE_API_BASE_URL`.

Docs:

- Update README and BUILD_AND_DEPLOY to explain that `--no-verify-jwt` is intentional only because the function performs route-level JWT verification itself.
- Remove permit-all guidance.
- Add a smoke-test section for register, login, authenticated API call, logout, and blocked unauthenticated call.

## Error Handling

- Missing token: `401 Unauthorized`.
- Invalid or expired token: `401 Unauthorized`.
- Missing profile: `403 Forbidden` with a message instructing an admin to check the account.
- Insufficient role: `403 Forbidden`.
- Supabase/database failure: current `500` wrapper behavior stays unchanged.

## Testing

Minimum automated checks:

- Auth route guard redirects unauthenticated users.
- API client attaches bearer token for authenticated requests.
- API client does not attach JSON `Content-Type` to GET requests.
- Edge auth helper rejects missing bearer token.
- Edge auth helper accepts a valid user/profile pair.
- SQL migration can be reset locally.

Manual smoke tests:

1. Register a new account.
2. Confirm the app opens `/dashboard`.
3. Verify the new profile is `admin`.
4. Load catalog, inventory, orders, and dashboard data.
5. Logout.
6. Refresh a protected route and confirm it redirects to `/login`.
7. Call a business API without `Authorization` and confirm `401`.

## Implementation Order

1. Add Supabase frontend env keys and client.
2. Add auth context/session provider.
3. Add login/register pages and protected routes.
4. Attach bearer token in the API client.
5. Add auth/RLS migration and retire permit-all policy.
6. Add Edge Function auth/role gate.
7. Update deploy docs.
8. Run build, tests, and smoke checks.

## Open Decisions

- Whether production signup should stay open forever or move to invite/admin-created users after the initial setup.
- Whether staff should later lose delete permissions, inventory export, role management only, or dashboard visibility.
- Whether `andr-app` should consume the same `frontend` build or receive a copied auth implementation.
