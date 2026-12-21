# Client account portal

- `/client/signup`: client registration, even while the marketing site's public signup is waitlist-only.
- `/client/login`: client sign-in and confirmation email resend.
- `/client`: sends authenticated clients to `/dashboard/account`; others to client sign-in.
- `/dashboard/account`: account email, reusable login URL, copyable sign-in details, password reset email, and links to artist profile and campaign tools.

The landing page's Sign In buttons open the client portal. Client Account is also available in desktop navigation and the mobile More menu. Existing public client report URLs retain their existing behavior; this change does not connect those public reports to private accounts.

## Account delivery

Clients choose their own password. Supabase sends a confirmation link when email confirmation is enabled. Signup with no session shows a check-inbox screen, clears passwords from the form, and offers a rate-limited resend. Signup with a session goes directly to the account dashboard. The same confirmation handling is shared with the existing artist signup form.

Clients can copy their email and login URL from the account dashboard; passwords are never included. Password recovery uses the existing Supabase recovery flow and `/reset-password`. Accounts marked `must_change_password` are routed to password setup before protected dashboard pages render. This is a navigation rule; backend authorization must always rely on Supabase session verification and row-level security.

## Deployment requirements

1. Configure the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` build variables.
2. In Supabase Authentication URL Configuration, allow the deployed origin followed by `/client`, `/dashboard`, and `/reset-password`. Add equivalent URLs for approved preview/local environments.
3. Enable email confirmation and configure production SMTP. Ensure the confirmation template uses Supabase's `{{ .ConfirmationURL }}` so redirect destinations are retained.
4. Verify existing `artist_preferences` schema and row-level security permit each authenticated user to read and update only their own profile. This change uses the existing profile tools and introduces no new tables or policies.
5. Smoke-test a real client signup, confirmation email, sign-in, saved profile, sign-out, and recovery email in the deployed environment before launch. Local browser tests mock Supabase and do not verify email delivery or production database permissions.

Marketing waitlist mode remains enabled. The client signup URL is publicly accessible; it is not invitation-only.

## Verification

`npm run build`

`npx playwright install chromium` (first setup only), then `npm run test:client`.

For an installed Chrome browser: `PLAYWRIGHT_CHANNEL=chrome npm run test:client`.

The test server uses a dummy Supabase project with mocked network responses. Tests do not create real accounts or send real emails.
