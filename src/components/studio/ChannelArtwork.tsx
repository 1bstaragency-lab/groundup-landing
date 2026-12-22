import type { CatalogSection } from '../../lib/portalShared'
import './channelArtwork.css'

const palette: Record<CatalogSection, [string, string]> = {
  tiktok: ['#67e8df', '#ff6689'], instagram: ['#f39acb', '#eeb56a'],
  twitter: ['#e5e7eb', '#9da4ad'], blogs: ['#f0eee5', '#a2a19b'],
  spotify: ['#73e39b', '#2b9861'], youtube: ['#ff7774', '#bb3737'],
  soundcloud: ['#ffab67', '#ed652b'], strategy: ['#8acbff', '#5287d4'],
}

/** Original GrounduP illustrations. The adjacent channel label carries the meaning. */
export function ChannelArtwork({ channel }: { channel: CatalogSection }) {
  const [light, dark] = palette[channel]
  return (
    <svg className="channel-artwork" viewBox="0 0 320 92" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" style={{ color: light }}>
      <rect width="320" height="92" fill="#171917"/>
      <g stroke={light} opacity=".13" strokeWidth=".7">
        {Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${i * 20} 0v92`}/>)}
        {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M0 ${i * 20}h320`}/>)}
      </g>
      {channel === 'tiktok' ? <g>
        {Array.from({ length: 72 }, (_, i) => {
          const h = 5 + Math.abs(Math.sin(i * .37) * Math.cos(i * .11)) * 62
          return <rect key={i} x={13 + i * 4.2} y={46 - h / 2} width="2" height={h} rx="1" fill={i % 5 === 0 ? dark : light}/>
        })}
      </g> : channel === 'spotify' || channel === 'soundcloud' ? <g fill="none">
        {Array.from({ length: 13 }, (_, i) => <ellipse key={i} cx="160" cy="46" rx={16 + i * 11} ry={5 + i * 3.6} stroke={i % 3 ? light : dark} strokeWidth="1.4" opacity={.9 - i * .035}/>)}
        <circle cx="160" cy="46" r="5" fill={light}/>
      </g> : channel === 'twitter' || channel === 'blogs' ? <g transform="translate(72 12) rotate(-4 88 34)">
        <rect x="0" y="0" width="176" height="68" rx="3" fill="#292b28" stroke={light}/>
        <path d="M12 13h105M12 19h151" stroke={light} strokeWidth="3"/>
        <path d="M12 29h67v26H12z" fill={dark} opacity=".7"/>
        {Array.from({ length: 4 }, (_, i) => <path key={i} d={`M89 ${31 + i * 7}h73`} stroke={light} opacity=".6" strokeWidth="2"/>)}
      </g> : channel === 'youtube' ? <g>
        {[0, 1, 2].map((n) => <g key={n} transform={`translate(${83 + n * 48} ${15 + n * 3})`}>
          <rect width="70" height="49" rx="5" fill="#29201e" stroke={n === 1 ? light : dark}/>
          <path d="M29 13l17 11-17 11z" fill={light}/>
        </g>)}
      </g> : <g fill="none" strokeWidth="2">
        {Array.from({ length: 7 }, (_, i) => <path key={i} d={`M${27 + i * 18} 74 L${100 + i * 16} ${16 + (i % 2) * 8} L${176 + i * 16} 74`} stroke={i % 2 ? dark : light} opacity={.95 - i * .05}/>)}
      </g>}
    </svg>
  )
}
