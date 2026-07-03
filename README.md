# QLBH Supabase Rebuild

Rebuild hệ thống quản lý bán hàng/kho từ `SOURCE_SYSTEM_SPEC.md` bằng React/Vite/TypeScript và Supabase PostgreSQL/Edge Functions.

Mục tiêu chính là giữ nguyên hành vi nghiệp vụ đã đặc tả: API shape, validation, state machine, tồn kho theo ledger, side effect đơn hàng/kho, error wrapper và các phần chưa xác định từ source.

## Tech Stack

- Frontend: React, Vite, TypeScript strict mode, CSS responsive.
- Backend: Supabase Edge Functions chạy Deno.
- Database: Supabase PostgreSQL, SQL migrations, enum, FK, index.
- Authorization: Supabase Auth with `admin`, `manager`, and `staff` roles. Public signup is disabled; admins/managers create internal users and assign detailed staff permissions.

## Cấu Trúc

```text
/
├── README.md
├── BUILD_AND_DEPLOY.md
├── .env.example
├── frontend/
│   ├── package.json
│   └── src/
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   ├── seed.sql
│   ├── functions/api/
│   └── policies/
└── docs/
    ├── API_MAPPING.md
    ├── DATABASE_MAPPING.md
    ├── BUSINESS_RULES_MAPPING.md
    └── TODO_UNKNOWNS.md
```

## Module Chính

- Tổng quan thống kê doanh thu, vốn nhập, lợi nhuận, trạng thái đơn.
- Danh mục, sản phẩm, phân loại sản phẩm.
- Kho: nhập batch, xuất thủ công theo lô, summary, import options.
- Đơn hàng: `ONLINE`, `IN_STORE`, state machine, xuất kho, hủy, hoàn kho.
- Đơn vị giao hàng và shipper.
- Legacy `sale_records`.

## Quick Start

```bash
supabase start
supabase db reset
supabase functions serve api --no-verify-jwt

cd frontend
npm install
npm run dev
```

`--no-verify-jwt` is intentional for this multi-route function: `/health` and CORS preflight stay public, while `/api/v1/*` validates JWT inside the function.

Frontend dùng `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, ví dụ local:

```text
VITE_API_BASE_URL=http://127.0.0.1:54321/functions/v1/api/api/v1
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<local-anon-key>
```

Nếu repo root `.env` đã có `SUPABASE_URL` và `SUPABASE_ANON_KEY`, Vite sẽ map riêng hai biến public này cho frontend. Không đưa `SUPABASE_SERVICE_ROLE_KEY` vào frontend/Vercel client env.

## Auth Và Phân Quyền

- Tắt public signup trong Supabase Auth; tài khoản được tạo từ màn `Người dùng`.
- `admin`: full quyền, có thể quản lý manager/staff nhưng app không tạo hoặc reset admin.
- `manager`: full quyền, có thể tạo/cập nhật/reset mật khẩu manager và staff.
- `staff`: quyền theo JSON từng module/action; tài khoản staff tạo từ màn `Người dùng` được gán mặc định quyền quản lý đơn hàng, xem kho, xem đơn vị giao hàng và sản phẩm.
- Business data không được truy cập trực tiếp bằng Supabase anon/authenticated client; frontend đi qua Edge Function để enforce permission.
- Người dùng tự cập nhật hồ sơ tại `Hồ sơ cá nhân` bằng nút avatar góc phải header.

## Tài Liệu

- [BUILD_AND_DEPLOY.md](BUILD_AND_DEPLOY.md)
- [docs/API_MAPPING.md](docs/API_MAPPING.md)
- [docs/DATABASE_MAPPING.md](docs/DATABASE_MAPPING.md)
- [docs/BUSINESS_RULES_MAPPING.md](docs/BUSINESS_RULES_MAPPING.md)
- [docs/TODO_UNKNOWNS.md](docs/TODO_UNKNOWNS.md)
