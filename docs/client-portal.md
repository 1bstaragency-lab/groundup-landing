# Client accounts and campaign portal

- `/client/signup`, `/client/login`: Supabase account with email confirmation. Open even while public signup is waitlist-only.
- `/client`: where confirmation links land; forwards to `/portal`.
- `/portal`: build, submit and follow campaigns. Accepts a verified website account or an access code issued by an admin.
- `/portal/admin`: submitted campaigns, scheduling, client updates, clients, custom requests.
- `/admin`: users, waitlist and creators. Uses the same admin session as `/portal/admin`.

## How sign-in connects

`POST /api/portal/session` checks the Supabase access token, requires a confirmed email, then finds or creates the portal client and sets the portal cookie. A client an admin set up earlier is linked by that verified email.

Supabase reports success but sends nothing when someone signs up with an already confirmed email. The signup form detects this (empty `identities`) and offers sign-in or a password reset.

## Catalog

`CATALOG_SECTIONS` in `src/lib/portalShared.ts` defines the sections. Accounts come from `src/data/influencers.ts`; `sectionForCreator` places each one, with X accounts in the `Rap Blog` category going to Blogs & press. Services carry their own `section`. Contact details never reach the client response.

## Requirements

- `PORTAL_ADMIN_PASSWORD`: without it both admin areas stay locked.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` available to functions as well as the build.
- `STRIPE_SECRET_KEY`: submitting a campaign creates a real invoice.
- Supabase redirect allowlist: the site origin plus `/client`, `/dashboard`, `/reset-password`. Preview URLs are not on it, so confirmation links from a preview open the live site.

## Tests

`npm run test:client` and `npm run test:portal`. Both mock every API.
