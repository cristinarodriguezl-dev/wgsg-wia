// Monta el SVG completo de una criatura a partir de sus piezas y colores.
// No depende de React ni de PixiJS: lo usan el editor y el mundo.
import { PART_SLOTS } from '../data/creatureParts.js'
import { darken } from './colors.js'

export const CREATURE_SVG_SIZE = 120

function findPart(slotKey, optionId) {
  const slot = PART_SLOTS.find((s) => s.key === slotKey)
  return slot.options.find((o) => o.id === optionId) ?? slot.options[0]
}

export function buildCreatureSvg({ parts, colors }) {
  const c = {
    main: colors.main,
    second: colors.second,
    outline: darken(colors.main, 0.35),
    ink: '#3a3350',
  }
  const draw = (slotKey) => findPart(slotKey, parts[slotKey]).draw(c)

  // Orden de dibujo: lo de atrás primero.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CREATURE_SVG_SIZE}" height="${CREATURE_SVG_SIZE}" viewBox="0 0 120 120">
    ${draw('tail')}
    ${draw('ears')}
    <ellipse cx="46" cy="101" rx="9" ry="6" fill="${c.main}" stroke="${c.outline}" stroke-width="3"/>
    <ellipse cx="74" cy="101" rx="9" ry="6" fill="${c.main}" stroke="${c.outline}" stroke-width="3"/>
    <circle cx="60" cy="70" r="32" fill="${c.main}" stroke="${c.outline}" stroke-width="3"/>
    <ellipse cx="60" cy="86" rx="16" ry="11" fill="${c.second}" opacity="0.9"/>
    <circle cx="40" cy="76" r="4" fill="#ff9fb2" opacity="0.6"/>
    <circle cx="80" cy="76" r="4" fill="#ff9fb2" opacity="0.6"/>
    ${draw('eyes')}
    ${draw('mouth')}
  </svg>`
}

export function creatureSvgDataUrl(creature) {
  return 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(buildCreatureSvg(creature))
}
