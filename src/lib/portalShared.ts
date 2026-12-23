/**
 * Constants shared by the client campaign portal (browser) and its API
 * (netlify/functions/portal-*.ts). Keep this file dependency-free.
 */

export const MIN_BUDGET = 350;
export const MAX_BUDGET = 10_000;

export type CampaignStatus =
  | 'submitted'
  | 'awaiting_payment'
  | 'kickoff'
  | 'outreach'
  | 'production'
  | 'live'
  | 'reporting'
  | 'completed'
  | 'cancelled';

/** The pipeline a campaign moves through, in order. */
export const CAMPAIGN_STAGES: { id: CampaignStatus; label: string; blurb: string }[] = [
  { id: 'submitted',        label: 'Submitted',        blurb: 'Campaign received by the GrounduP team.' },
  { id: 'awaiting_payment', label: 'Invoice sent',     blurb: 'Pay the invoice to start your campaign.' },
  { id: 'kickoff',          label: 'Kickoff',          blurb: 'Payment received. Strategy and planning underway.' },
  { id: 'outreach',         label: 'Creator outreach', blurb: 'Booking creators and placements.' },
  { id: 'production',       label: 'Content production', blurb: 'Creators are making content.' },
  { id: 'live',             label: 'Live',             blurb: 'Content is posting and the campaign is running.' },
  { id: 'reporting',        label: 'Reporting',        blurb: 'Collecting results and final numbers.' },
  { id: 'completed',        label: 'Completed',        blurb: 'Campaign wrapped.' },
];

export const STATUS_LABEL: Record<CampaignStatus, string> = {
  ...Object.fromEntries(CAMPAIGN_STAGES.map(s => [s.id, s.label])),
  cancelled: 'Cancelled',
} as Record<CampaignStatus, string>;

export const ALL_STATUSES: CampaignStatus[] = [...CAMPAIGN_STAGES.map(s => s.id), 'cancelled'];

/** Where every creator, page, playlist and service sits in the catalog. Each entry belongs to exactly one section. */
export const CATALOG_SECTIONS = [
  { id: 'tiktok',     label: 'TikTok influencers', noun: 'creators',  blurb: 'Creators who put your sound in front of their audience.' },
  { id: 'instagram',  label: 'Instagram',          noun: 'pages',     blurb: 'Culture, music and meme pages for posts, stories and Reels.' },
  { id: 'twitter',    label: 'X / Twitter',        noun: 'accounts',  blurb: 'Music, news and fashion accounts that start the conversation.' },
  { id: 'blogs',      label: 'Blogs & press',      noun: 'blogs',     blurb: 'Rap blogs and publications for features and write-ups.' },
  { id: 'spotify',    label: 'Spotify',  noun: 'playlists', blurb: 'Independent curators and playlists to pitch your record to.' },
  { id: 'youtube',    label: 'YouTube',            noun: 'channels',  blurb: 'Channels for premieres, reactions and features.' },
  { id: 'soundcloud', label: 'SoundCloud',         noun: 'accounts',  blurb: 'Reposts and placements with underground tastemakers.' },
  { id: 'strategy',   label: 'Ads + Strategy',     noun: 'services',  blurb: 'Paid ads, content and planning run by our team.' },
] as const;

export type CatalogSection = (typeof CATALOG_SECTIONS)[number]['id'];

export const SECTION_LABEL = Object.fromEntries(CATALOG_SECTIONS.map(s => [s.id, s.label])) as Record<CatalogSection, string>;

export function sectionForCreator(platform: string, category?: string | null): CatalogSection {
  if (platform === 'Blog' || category === 'Rap Blog') return 'blogs';
  return ({ TikTok: 'tiktok', Instagram: 'instagram', Twitter: 'twitter', Spotify: 'spotify', YouTube: 'youtube', SoundCloud: 'soundcloud' } as Record<string, CatalogSection>)[platform] ?? 'strategy';
}

/** Groups campaign selections by section, in catalog order. Items saved without a section land in "Other". */
export function groupBySection<T extends { section?: string }>(items: T[]): { id: string; label: string; items: T[] }[] {
  const groups = CATALOG_SECTIONS.map(s => ({ id: s.id as string, label: s.label as string, items: items.filter(i => i.section === s.id) }));
  const other = items.filter(i => !CATALOG_SECTIONS.some(s => s.id === i.section));
  return [...groups, { id: 'other', label: 'Other', items: other }].filter(g => g.items.length > 0);
}

export const SCHEDULE_STATUSES = ['scheduled', 'posted', 'cancelled'] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

/** Marketing bundles a client can drag into a campaign alongside influencers. */
export interface MarketingService {
  id: string;
  name: string;
  description: string;
  category: string;
  section: CatalogSection;
  startingPrice?: number;
  highlights?: string[];
}

export const MARKETING_SERVICES: MarketingService[] = [
  { id: 'svc-tiktok-ugc', name: 'TikTok UGC Sound Push', category: 'Social', section: 'tiktok', startingPrice: 750,
    description: 'Put your sound into original creator videos and introduce your release to new audiences.', highlights: ['5 influencers', '100K–500K estimated views · not guaranteed'] },
  { id: 'svc-meme-pages', name: 'Meme & Fan Page Network', category: 'Social', section: 'instagram', description: 'Coordinated posts across meme, culture and fan pages.' },
  { id: 'svc-playlists', name: 'Spotify Playlist Push', category: 'Streaming', section: 'spotify',
    description: 'Reach relevant listeners through independent playlist pitching. Authentic listening and saves can help Spotify understand your audience and support long-term discovery and profile growth. Placements and algorithmic results are not guaranteed.', highlights: ['Audience-matched curator outreach', 'Long-term listener discovery'] },
  { id: 'svc-paid-ads', name: 'Meta / Instagram Ads', category: 'Ads', section: 'strategy', startingPrice: 500,
    description: 'Run targeted Facebook and Instagram ads to grow your listeners or social following.', highlights: ['Campaign setup, targeting and optimization'] },
  { id: 'svc-tiktok-ads', name: 'TikTok Ads', category: 'Ads', section: 'strategy',
    description: 'Promote your release with TikTok ads to reach listeners and grow your following.' },
  { id: 'svc-youtube-ads', name: 'YouTube Ads', category: 'Ads', section: 'strategy',
    description: 'Promote your music video to relevant audiences on YouTube.' },
  { id: 'svc-spotify-ads', name: 'Spotify Ads', category: 'Ads', section: 'strategy',
    description: 'Explore Spotify advertising to reach listeners and introduce your release.' },
  { id: 'svc-press', name: 'Twitter / Media Blog Release Push', category: 'Press', section: 'twitter', startingPrice: 600,
    description: 'An “out now” release-day push across X / Twitter media and music blogs.', highlights: ['5–10 blogs covering your release', 'Release-day coverage plan'] },
  { id: 'svc-content', name: 'Short-form Content Pack', category: 'Creative', section: 'strategy', description: 'Edits, visualizers and hooks made for Reels, Shorts and TikTok.' },
  { id: 'svc-youtube', name: 'YouTube Reactors', category: 'Streaming', section: 'youtube', startingPrice: 700,
    description: 'Creators react to your song and music video live on YouTube, with reactions uploaded for audiences to discover afterward.', highlights: ['10–20 YouTube reactions', 'Song + music video coverage'] },
  { id: 'svc-rollout', name: 'Rollout Strategy Session', category: 'Strategy', section: 'strategy', description: 'A release plan from the GrounduP team built around your goals.' },
];

export function formatUSD(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents % 100 === 0 ? 0 : 2 });
}
