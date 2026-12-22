-- 1) First create the initial super-admin identity in Supabase Dashboard:
-- Authentication -> Users -> Add user -> enter email + password.
-- Disable/skip email confirmation where the dashboard option permits.
-- This is needed because Supabase Auth passwords must be securely hashed;
-- do NOT insert plaintext passwords directly into auth.users.
--
-- 2) Run the query below, replacing the email with the account email.
-- It promotes that existing Auth identity to super admin.

create table if not exists public.super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

alter table public.super_admins enable row level security;

drop policy if exists "Super admins can read their own membership" on public.super_admins;
create policy "Super admins can read their own membership"
on public.super_admins for select to authenticated
using (user_id = auth.uid());

-- INSERT QUERY: replace admin@example.com
insert into public.super_admins (user_id)
select id from auth.users
where lower(email) = lower('admin@example.com')
on conflict (user_id) do nothing;

-- Confirm the user was promoted:
select sa.user_id, au.email, sa.created_at
from public.super_admins sa
join auth.users au on au.id = sa.user_id
where lower(au.email) = lower('admin@example.com');
