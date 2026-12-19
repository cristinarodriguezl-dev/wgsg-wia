import { buildCreatureSvg, CREATURE_SVG_SIZE } from '../render/creatureSvg.js'

// Dibuja una criatura con el mismo SVG que usa el mundo.
export default function CreaturePreview({ creature, size = 120 }) {
  const svg = buildCreatureSvg(creature).replace(
    `width="${CREATURE_SVG_SIZE}" height="${CREATURE_SVG_SIZE}"`,
    `width="${size}" height="${size}"`,
  )
  return (
    <div
      className="svg-preview"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
