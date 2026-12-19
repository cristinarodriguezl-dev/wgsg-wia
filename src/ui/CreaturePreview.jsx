import { buildCreatureSvg } from '../render/creatureSvg.js'

// Dibuja una criatura con el mismo SVG que usa el mundo.
export default function CreaturePreview({ creature, size = 120 }) {
  return (
    <div
      className="creature-preview"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{
        __html: buildCreatureSvg(creature).replace(
          /width="120" height="120"/,
          `width="${size}" height="${size}"`,
        ),
      }}
    />
  )
}
