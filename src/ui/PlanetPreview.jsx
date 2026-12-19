import { getPlanetLook } from '../render/planetLook.js'

// Vista previa del planeta en SVG (radio 1 escalado a 100).
export default function PlanetPreview({ planet, size = 240 }) {
  const look = getPlanetLook(planet)
  const R = 100

  return (
    <svg width={size} height={size} viewBox="-110 -110 220 220" className="planet-preview">
      <defs>
        <clipPath id="planet-clip">
          <circle cx="0" cy="0" r={R} />
        </clipPath>
      </defs>
      <circle cx="0" cy="0" r={R} fill={look.ocean} />
      <g clipPath="url(#planet-clip)">
        {look.land.map((spot, i) => (
          <circle key={i} cx={spot.x * R} cy={spot.y * R} r={spot.r * R} fill={look.landColor} />
        ))}
        {look.trees.map((tree, i) => (
          <circle key={i} cx={tree.x * R} cy={tree.y * R} r={5} fill={look.treeColor} />
        ))}
      </g>
      <circle cx="0" cy="0" r={R} fill="none" stroke={look.oceanOutline} strokeWidth="5" />
    </svg>
  )
}
