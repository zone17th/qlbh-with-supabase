# Build And Deploy

## Prerequisites

- Node.js 20+ và npm.
- Supabase CLI.
- Tài khoản Supabase.
- Tài khoản Vercel.

## Tạo Supabase Project

1. Tạo project mới trên Supabase.
2. Lấy `Project URL`, `anon key`, `service_role key`.
3. Bật Supabase Auth trong project.
4. Không đưa `service_role key` vào frontend hoặc Vercel client env.

## Setup Biến Môi Trường

Supabase Edge Functions tự inject các biến reserved sau khi deploy:

```text
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Không chạy `supabase secrets set` cho các tên bắt đầu bằng `SUPABASE_`; Supabase CLI sẽ skip các tên này. Với local development, `supabase functions serve` cũng cung cấp các biến này khi chạy trong project đã `supabase start`.

Tạo `frontend/.env.local`:

```text
VITE_API_BASE_URL=http://127.0.0.1:54321/functions/v1/api/api/v1
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<local-anon-key>
```

Production Vercel:

```text
VITE_API_BASE_URL=https://<project-ref>.functions.supabase.co/api/api/v1
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

## Chạy Migration

Local:

```bash
supabase start
supabase db reset
```

Remote:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Auth phải được bật trên Supabase project. Migration tạo `user_profiles`, role `admin`/`staff`, signup trigger mặc định `admin`, và RLS authenticated-only cho business tables.

## Seed Data

Local `supabase db reset` tự chạy `supabase/seed.sql`.

Remote:

```bash
psql "<database-url>" -f supabase/seed.sql
```

## Deploy Edge Functions

```bash
npx supabase functions deploy api --no-verify-jwt
```

`--no-verify-jwt` is intentional for this multi-route function: `/health` and CORS preflight stay public, while `/api/v1/*` validates JWT inside the function.

Smoke test:

```bash
curl -i https://<project-ref>.functions.supabase.co/api/health
curl -i https://<project-ref>.functions.supabase.co/api/api/v1/product-categories

TOKEN="<access-token-from-login>"
curl -i -H "Authorization: Bearer $TOKEN" https://<project-ref>.functions.supabase.co/api/api/v1/product-categories
```

Expected: health returns `200`; unauthenticated business API returns `401`; authenticated API after login token returns `200`.

## Chạy Frontend Local

```bash
cd frontend
npm install
npm run dev
```

Mở `http://localhost:5173`.

## Build Frontend

```bash
cd frontend
npm run build
```

Output nằm ở `frontend/dist`.

## Deploy Frontend Lên Vercel

1. Import repository vào Vercel.
2. Root Directory: `frontend`.
3. Build Command: `npm run build`.
4. Output Directory: `dist`.
5. Thêm env `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Test Sau Deploy

1. Mở `/dashboard`, chưa đăng nhập thì redirect sang `/login`.
2. Đăng ký hoặc đăng nhập; user mới mặc định role `admin`.
3. Kiểm tra API summary không lỗi.
4. Tạo danh mục.
5. Tạo sản phẩm có ít nhất một phân loại.
6. Nhập kho.
7. Tạo đơn `ONLINE`, chuyển `PACKAGED -> SHIPPING -> SHIPPED`.
8. Tạo đơn `IN_STORE`, kiểm tra status `PAYMENT_PENDING`, sau đó `COMPLETED`.
9. Hủy đơn `IN_STORE` và chọn hoàn kho.
10. Logout, gọi business API không có token và kiểm tra `401`.

## Troubleshooting

- `Missing SUPABASE_SERVICE_ROLE_KEY`: kiểm tra function có chạy qua Supabase Edge Runtime không; đây là reserved variable do Supabase tự inject, không set bằng `supabase secrets set`.
- Frontend báo `Failed to fetch`: kiểm tra `VITE_API_BASE_URL` và CORS.
- `relation does not exist`: chưa chạy migration hoặc chưa link đúng project.
- `permission denied`: kiểm tra Supabase Auth đã bật, migration auth/RLS đã chạy, và request gửi `Authorization: Bearer <access-token>`.
- `ONLINE SHIPPED -> COMPLETED` bị từ chối: đây là behavior đúng theo backend source, `SHIPPED` là terminal cho `ONLINE`.
