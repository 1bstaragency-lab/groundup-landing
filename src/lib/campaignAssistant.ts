import type { CatalogSection } from './portalShared'

export interface CampaignSuggestion {
  kind: 'influencer' | 'service'
  id: string
  reason: string
}

export interface CampaignSuggestions {
  summary: string
  suggestions: CampaignSuggestion[]
}

export interface CampaignIntent {
  sections: CatalogSection[]
  keywords: string[]
  maxFollowers: number | null
  budget: number | null
}
