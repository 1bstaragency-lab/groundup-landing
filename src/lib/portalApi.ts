import type { CampaignStatus, CatalogSection, MarketingService, ScheduleStatus } from './portalShared';

export interface PortalClient { id: number; name: string; company: string; email: string }

export interface CatalogInfluencer {
  id: string;
  name: string;
  handle: string;
  profileUrl?: string | null;
  profileLinkLabel?: string;
  metricsVerified?: boolean;
  externalRate?: { amountUsd: number; sourceUrl: string; checkedOn: string } | null;
  researchSource?: { name: string; url: string; checkedOn: string };
  soundcloudAnalytics?: {
    followers: number | null;
    following: number | null;
    checkedAt: string;
    sourceUrl: string;
    status: 'pending' | 'verified';
  };
  platform: string;
  section: CatalogSection;
  followers: number;
  tier: string | null;
  category: string | null;
  niche: string;
  location: string;
  avgViews: number | null;
  engagementRate: number;
}

export interface CampaignItem { kind: 'influencer' | 'service'; id: string; name: string; detail?: string; section?: string }

/** One dated piece of campaign work. `notes` is only sent to admins. */
export interface ScheduleEntry {
  id: number;
  campaignId: number;
  itemKey: string | null;
  title: string;
  section: string;
  scheduledAt: string;
  status: ScheduleStatus;
  link: string | null;
  notes?: string;
}

export interface CampaignUpdate {
  id: number;
  campaignId: number;
  kind: 'system' | 'milestone' | 'stage' | 'update' | string;
  title: string;
  body: string;
  metricLabel: string | null;
  metricValue: string | null;
  link: string | null;
  createdAt: string;
}

export interface PortalCampaign {
  id: number;
  clientId: number;
  title: string;
  budgetCents: number;
  goals: string;
  releaseLink: string;
  releaseDate: string | null;
  items: CampaignItem[];
  status: CampaignStatus;
  stripeInvoiceId: string | null;
  invoiceUrl: string | null;
  invoiceNumber: string | null;
  invoiceError?: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  updates: CampaignUpdate[];
  schedule: ScheduleEntry[];
}

export interface CustomRequest {
  id: number;
  clientId: number | null;
  name: string;
  email: string;
  company: string;
  budgetRange: string;
  timeline: string;
  message: string;
  status: 'new' | 'contacted' | 'closed';
  createdAt: string;
}

export interface AdminClient { id: number; name: string; company: string; email: string; createdAt: string; lastLoginAt: string | null }

export type { MarketingService };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    const msg = (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string')
      ? (data as { error: string }).error
      : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const post = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) });
export const patch = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) });

export function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

export function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
