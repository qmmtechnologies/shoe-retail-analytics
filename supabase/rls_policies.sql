-- Apply after the original schema and franchise-login extension.
-- super_admins table and its self-read policy are created by setup_super_admin.sql.

-- Profile: user can read own profile.
drop policy if exists "Users read own profile" on public.user_profiles;
create policy "Users read own profile" on public.user_profiles
for select to authenticated using (user_id=auth.uid());

-- Franchise user membership: authenticated users can read their own membership.
drop policy if exists "Users read own franchise membership" on public.franchise_users;
create policy "Users read own franchise membership" on public.franchise_users
for select to authenticated using (user_id=auth.uid() and is_active=true);

-- A franchise user can read only franchises they are actively assigned to.
drop policy if exists "Users read assigned franchises" on public.franchises;
create policy "Users read assigned franchises" on public.franchises
for select to authenticated using (
 exists(select 1 from public.franchise_users fu where fu.franchise_id=franchises.franchise_id and fu.user_id=auth.uid() and fu.is_active=true)
 or exists(select 1 from public.super_admins sa where sa.user_id=auth.uid())
);

-- Assigned franchise users can see only the stores linked to their franchise.
drop policy if exists "Users read assigned franchise stores mapping" on public.franchise_stores;
create policy "Users read assigned franchise stores mapping" on public.franchise_stores
for select to authenticated using (
 exists(select 1 from public.franchise_users fu where fu.franchise_id=franchise_stores.franchise_id and fu.user_id=auth.uid() and fu.is_active=true)
 or exists(select 1 from public.super_admins sa where sa.user_id=auth.uid())
);

drop policy if exists "Users read stores within assigned franchises" on public.stores;
create policy "Users read stores within assigned franchises" on public.stores
for select to authenticated using (
 exists(select 1 from public.franchise_stores fs join public.franchise_users fu on fu.franchise_id=fs.franchise_id where fs.store_id=stores.store_id and fu.user_id=auth.uid() and fu.is_active=true)
 or exists(select 1 from public.super_admins sa where sa.user_id=auth.uid())
);

-- Admin writes are routed through Netlify Functions with the server-only service role key.
-- This frontend has no direct browser-side writes for franchise/store/user administration.
