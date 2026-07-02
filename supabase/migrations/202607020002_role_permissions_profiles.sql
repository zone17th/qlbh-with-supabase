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
