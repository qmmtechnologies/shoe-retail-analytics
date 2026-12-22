# Shoe Retail Analytics Platform — Netlify MVP

A React + Vite frontend designed for Netlify, using Supabase Auth and PostgreSQL.

## Included
- Email/password login
- Super Admin dashboard
- Create franchises
- Create stores and map each store to a franchise
- Create franchise login accounts (email confirmed in Auth, no invitation email sent)
- Franchise-user dashboard placeholder
- Server-side Netlify Function for privileged admin operations
- SQL to promote initial super admin and starter RLS policies

## 1. Supabase SQL setup
Run in Supabase SQL Editor, in this order:
1. Your existing `shoe_retail_analytics_schema.sql`
2. Your existing `shoe_retail_franchise_login_extension.sql`
3. `supabase/setup_super_admin.sql` (creates super_admins; the insert is also a template)
4. `supabase/rls_policies.sql`

## 2. Create the initial Super Admin Auth account
In Supabase Dashboard: Authentication → Users → Add user. Enter email and password; avoid sending an invite/confirmation email. Auth passwords must be created via Supabase Auth (do not insert plaintext password into SQL).

Then edit the email in the INSERT query inside `supabase/setup_super_admin.sql` and execute it. That Auth identity is now a super admin.

## 3. Local environment
```bash
npm install
cp .env.example .env
# Fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```
For local Netlify Functions, install Netlify CLI and run `netlify dev`.

## 4. Netlify deploy
- Connect repository to Netlify.
- Build command: `npm run build`
- Publish directory: `dist`
- Functions directory: `netlify/functions`
- Add environment variables in Netlify site settings:
  - `SUPABASE_URL` — scope: Functions
  - `SUPABASE_SERVICE_ROLE_KEY` — scope: Functions (secret)
  - `VITE_SUPABASE_URL` — scope: Build
  - `VITE_SUPABASE_ANON_KEY` — scope: Build
- Redeploy after setting variables.

**Never prefix the service-role key with `VITE_`; never place it in frontend code.**

## Notes
- No Supabase invite email is triggered for franchise user creation. The Netlify function calls `auth.admin.createUser` with `email_confirm: true`.
- User's initial password is entered by Super Admin and managed by Supabase Auth. Share it with the account holder through a secure out-of-band channel.
- Franchise user role detection requires an active `user_profiles` record and active `franchise_users` mapping.
- For MVP, the app uses a simple super-admin-only administration interface. Admin operations verify the bearer JWT server-side and check the super_admins table.
- Do a security review and test RLS against representative accounts before production use.
