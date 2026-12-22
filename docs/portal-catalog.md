# Existing client portal catalog

This work continues `agent-serve-sign-up-a884` (PR #10), the existing `/portal` campaign build. See `client-portal.md` for sign-in, sections and scheduling.

The authenticated catalog uses all 253 entries from `src/data/influencers.ts` and all eight entries from `MARKETING_SERVICES` in `src/lib/portalShared.ts`. It does not create duplicate database rows. Source IDs remain stable so submitted campaigns continue to resolve their selections. `netlify/functions/_shared/portalCatalog.ts` builds the allowlisted response used by both catalog browsing and campaign validation. Creator email and Instagram contact fields are omitted from this API response.

The portal groups the catalog into channel sections with per-section analytics, search and sorting, and shows retry states for catalog/campaign failures. Existing client campaigns drive the marketing overview. Campaign histories remain client-scoped by the existing API. Invoice/payment behavior is unchanged.

The saved marketing services are:

- TikTok UGC Sound Push
- Meme & Fan Page Network
- Spotify Playlist Push
- Meta / Instagram / TikTok Ads
- Twitter / Media Blog Release Push
- Short-form Content Pack
- YouTube Reactors
- Rollout Strategy Session

Design follows the live website and the existing portal preview: black surfaces, restrained white borders, warm-white type, gold pill controls, and Instrument Serif accents. Saved roster metrics are labeled as saved data, not a fresh platform sync.

No external CRM, ad account, Discord outreach list, or private Drive file was copied into the client catalog. Those need an explicit source and audience mapping; internal agency activity should not automatically appear in every client's account.

## Verification

- `npm run build`
- `npm run test:portal` after `npx playwright install chromium`, or `PLAYWRIGHT_CHANNEL=chrome npm run test:portal` with Chrome installed.

Browser tests use mocked portal APIs and a dummy Supabase project. They do not create real accounts, submit real campaigns, send outreach, or create Stripe invoices. Production invoice and database configuration remain the existing portal's deployment requirements.

## Platform styling and bundles

Platform tabs, charts and cards use channel-specific accents; Everything retains GroundUp yellow. Bundles retain stable service IDs. Starting prices are TikTok $750, paid social $500, Twitter/blogs $600 and YouTube $700; Spotify and other unpriced services show Request pricing. Estimated reach is labeled as an estimate. Selected bundle starting prices are summarized independently of the existing campaign budget/invoice flow.

The catalog publishes a public profile URL and label, without exposing raw email or contact fields. Standard social handles produce platform links. Spotify aliases are not playlist IDs: those entries link to the saved public curator Instagram profile and explicitly say the playlist link awaits verification. A validated HTTPS profileUrl can be supplied in the roster for a specific playlist or publication.

Client sign-in and registration reuse AuthOrbitPanel, including its original orbiting platform logos. Reduced-motion preferences stop the animation.

## TikTok discovery

The client catalog now limits legacy TikTok entries to publicly sourced snapshots. Counts are approximate and can change. TikTok engagement and view figures are withheld until verified. Sources used for the initial snapshots include [Jaylen & Kelsey](https://tokranks.com/creator/jaygonalwaysputakonit), [Jaaliyahtv](https://tokranks.com/all/tags/hypicus), [Nefertiti](https://kolens.ai/k/nefertiti061), and [Home of Black Music History](https://tokranks.com/fr/creator/blackmusiccentral).

The Netlify `tiktok-creator-discovery` scheduled function runs Mondays at 14:00 UTC. It uses `ANTHROPIC_API_KEY` with Anthropic web search enabled and stores candidates in the existing portal settings table. Search incurs provider usage charges. Open `/portal/admin` and select **TikTok discovery** to review the public profile, bio excerpt, and business contact. Only approved candidates appear in the client catalog. Business emails stay on the admin side. Search results may be incomplete or inaccurate, so verify the profile and bio before approval. If search fails, previous results are retained. Netlify scheduled functions run on published deploys; verify the first run in function logs.

Weekly discovery starts with artist sound pages and top posts for Playboi Carti, Lil Uzi Vert, Nettspend, Baby Osama, OsamaSon and Sixbill. The editable list is `DISCOVERY_ARTISTS` in `netlify/functions/_shared/creatorDiscovery.ts`. New candidates must include a TikTok sound URL, a matching creator video URL and public business bio evidence. Admin review should verify that the video actually uses the sound and is among its top posts. Search access may not expose TikTok rankings, so unsupported candidates are skipped.

The admin SoundCloud hosts tab contains the supplied host references for underground and cloud rap only. Instagram links are labeled by their URLs. These references are not automatically published to clients.

SoundCloud host analytics are searched weekly at 15:00 UTC using Anthropic web search. The admin tab displays sourced follower and following counts and track plays when available. Search results remain pending until manually verified. Instagram-only references are excluded from SoundCloud searches.
