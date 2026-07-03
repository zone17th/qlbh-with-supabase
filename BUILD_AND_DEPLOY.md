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

Auth phải được bật trên Supabase project. Migration tạo `user_profiles`, role `admin`/`manager`/`staff`, profile fields, staff permissions JSONB, và RLS authenticated-only cho business tables.

Trong Supabase Dashboard, vào Authentication -> Providers -> Email và tắt `Allow new users to sign up`. App không dùng public signup; admin/manager tạo user từ màn `Người dùng`. Nếu một Auth signup ngoài ý muốn vẫn lọt qua, trigger chỉ tạo profile `staff` không quyền.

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
6. Không thêm `SUPABASE_SERVICE_ROLE_KEY` vào Vercel client env.

## Test Sau Deploy

1. Mở `/dashboard`, chưa đăng nhập thì redirect sang `/login`.
2. Đăng nhập bằng tài khoản admin đã tạo thủ công.
3. Admin tạo manager.
4. Manager tạo staff và chỉ gán quyền mặc định cần thiết.
5. Staff không mở được `Tổng quan` hoặc `Người dùng`.
6. Staff quản lý được đơn hàng, xem kho và xem đơn vị giao hàng.
7. Manager reset mật khẩu staff.
8. User mở `Hồ sơ cá nhân` từ avatar góc phải header.
9. Header navigation hiển thị ngang trên desktop và menu gọn trên mobile/tablet.
10. Tạo đơn `ONLINE`, chuyển `PACKAGED -> SHIPPING -> SHIPPED`.
11. Tạo đơn `IN_STORE`, kiểm tra status `PAYMENT_PENDING`, sau đó `COMPLETED`.
12. Đăng xuất, gọi business API không có token và kiểm tra `401`.

## Troubleshooting

- `Missing SUPABASE_SERVICE_ROLE_KEY`: kiểm tra function có chạy qua Supabase Edge Runtime không; đây là reserved variable do Supabase tự inject, không set bằng `supabase secrets set`.
- Frontend báo `Failed to fetch`: kiểm tra `VITE_API_BASE_URL` và CORS.
- Frontend trắng màn với `Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY`: thêm `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` hoặc dùng root `.env` có `SUPABASE_URL`/`SUPABASE_ANON_KEY`; không dùng service role key ở frontend.
- Direct REST/PostgREST bằng anon/authenticated key bị chặn cho business tables; dùng Edge Function `/api/v1/*` để enforce phân quyền.
- `relation does not exist`: chưa chạy migration hoặc chưa link đúng project.
- `permission denied`: kiểm tra Supabase Auth đã bật, migration auth/RLS đã chạy, và request gửi `Authorization: Bearer <access-token>`.
- `ONLINE SHIPPED -> COMPLETED` bị từ chối: đây là behavior đúng theo backend source, `SHIPPED` là terminal cho `ONLINE`.
