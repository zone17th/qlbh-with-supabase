alter table user_profiles
add column if not exists must_change_password boolean not null default false;

create table if not exists public.user_password_setup_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists user_password_setup_tokens_one_open_per_user_idx
on public.user_password_setup_tokens(user_id)
where used_at is null;

alter table public.user_password_setup_tokens enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, role, permissions, must_change_password)
  values (new.id, coalesce(new.email, ''), 'staff', '{}'::jsonb, false)
  on conflict (id) do nothing;
  return new;
end;
$$;
