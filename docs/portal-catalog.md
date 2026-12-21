# Existing client portal catalog

This work continues `agent-serve-sign-up-a884` (PR #10), the existing `/portal` campaign build. It is independent of the separate Artist OS/Supabase account flow in PR #11.

The authenticated catalog uses all 253 entries from `src/data/influencers.ts` and all eight entries from `MARKETING_SERVICES` in `src/lib/portalShared.ts`. It does not create duplicate database rows. Source IDs remain stable so submitted campaigns continue to resolve their selections. `netlify/functions/_shared/portalCatalog.ts` builds the allowlisted response used by both catalog browsing and campaign validation. Creator email and Instagram contact fields are omitted from this API response.

The portal now shows roster and service totals; counts and filters derived from available platforms and categories; search for both creators and services; creator sorting; and retry states for catalog/campaign failures. Existing client campaigns drive the marketing overview. Campaign histories remain client-scoped by the existing API. Invoice/payment behavior is unchanged.

The saved marketing services are:

- TikTok UGC Sound Push
- Meme & Fan Page Network
- Playlist Pitching
- Paid Social Ads
- Press & Blog Features
- Short-form Content Pack
- YouTube Promotion
- Rollout Strategy Session

Design follows the live website and the existing portal preview: black surfaces, restrained white borders, warm-white type, gold pill controls, and Instrument Serif accents. Saved roster metrics are labeled as saved data, not a fresh platform sync.

No external CRM, ad account, Discord outreach list, or private Drive file was copied into the client catalog. Those need an explicit source and audience mapping; internal agency activity should not automatically appear in every client's account.

## Verification

- `npm run build`
- `npm run test:portal` after `npx playwright install chromium`, or `PLAYWRIGHT_CHANNEL=chrome npm run test:portal` with Chrome installed.

Browser tests use mocked portal APIs and a dummy Supabase project. They do not create real accounts, submit real campaigns, send outreach, or create Stripe invoices. Production invoice and database configuration remain the existing portal's deployment requirements.
