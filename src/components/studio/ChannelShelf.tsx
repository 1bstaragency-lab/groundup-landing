import { CATALOG_SECTIONS, type CatalogSection } from '../../lib/portalShared'
import { ChannelArtwork } from './ChannelArtwork'
import './channelShelf.css'

export function ChannelShelf({ value, onChange }: {
  value: CatalogSection | 'all'
  onChange: (value: CatalogSection | 'all') => void
}) {
  return <div className="channel-shelf" role="group" aria-label="Choose a marketing channel">
    {CATALOG_SECTIONS.map(channel => <button type="button" key={channel.id}
      aria-pressed={value === channel.id} onClick={() => onChange(channel.id)}>
      <ChannelArtwork channel={channel.id}/>
      <span>{channel.label.replace(/ influencers$/i, '')}</span>
    </button>)}
    <button type="button" className="channel-shelf-all" aria-pressed={value === 'all'} onClick={() => onChange('all')}>
      <span className="channel-shelf-star" aria-hidden="true">✦</span><span>Everything</span>
    </button>
  </div>
}
