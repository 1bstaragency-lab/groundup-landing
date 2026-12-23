export interface MusicCreatorResearch {
  id: string
  name: string
  platform: 'TikTok' | 'Instagram' | 'YouTube'
  sourceUrl: string
  sourceName: string
  checkedOn: string
  followers: number | null
  avgViews: number | null
  engagementRate: number | null
  genre: string
  rateUsd: number | null
  rateSourceUrl: string
  status: 'pending' | 'approved' | 'rejected'
}
