import { buildPlanetSvg } from '../render/planetSvg.js'

// Vista previa del planeta con el mismo SVG que usa el mundo.
export default function PlanetPreview({ planet, size = 320 }) {
  return (
    <div
      className="svg-preview"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: buildPlanetSvg(planet, size) }}
    />
  )
}
