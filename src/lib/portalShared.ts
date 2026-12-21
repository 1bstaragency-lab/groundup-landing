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

/** Marketing efforts a client can drag into a campaign alongside influencers. */
export interface MarketingService {
  id: string;
  name: string;
  description: string;
  category: string;
}

export const MARKETING_SERVICES: MarketingService[] = [
  { id: 'svc-tiktok-ugc',   name: 'TikTok UGC Sound Push',     category: 'Social',     description: 'Seed your sound with a wave of UGC creators to kick off organic trends.' },
  { id: 'svc-meme-pages',   name: 'Meme & Fan Page Network',   category: 'Social',     description: 'Coordinated posts across meme, culture and fan pages.' },
  { id: 'svc-playlists',    name: 'Playlist Pitching',         category: 'Streaming',  description: 'Pitch to independent Spotify and Apple Music curators.' },
  { id: 'svc-paid-ads',     name: 'Paid Social Ads',           category: 'Ads',        description: 'Meta and TikTok Spark Ads, managed and optimized by our team.' },
  { id: 'svc-press',        name: 'Press & Blog Features',     category: 'Press',      description: 'Placements on music blogs and digital publications.' },
  { id: 'svc-content',      name: 'Short-form Content Pack',   category: 'Creative',   description: 'Edits, visualizers and hooks made for Reels, Shorts and TikTok.' },
  { id: 'svc-youtube',      name: 'YouTube Promotion',         category: 'Streaming',  description: 'Channel features, Shorts pushes and pre-roll.' },
  { id: 'svc-rollout',      name: 'Rollout Strategy Session',  category: 'Strategy',   description: 'A release plan from the GrounduP team built around your goals.' },
];

export function formatUSD(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents % 100 === 0 ? 0 : 2 });
}
