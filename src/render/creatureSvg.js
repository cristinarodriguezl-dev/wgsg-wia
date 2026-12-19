// Monta el SVG completo de una criatura a partir de sus piezas y colores.
// No depende de React ni de PixiJS: lo usan el editor y el mundo.
// El volumen se consigue con degradados (luz arriba a la izquierda, sombra abajo).
import { darken, mixColors } from './colors.js'
import {
  BODIES,
  EYES,
  HEADS,
  LIMBS,
  MOUTHS,
  PATTERNS,
  TAILS,
  WINGS,
} from './creatureShapes.js'

export const CREATURE_SVG_SIZE = 160

let idCounter = 0

function pick(table, id, fallback) {
  return table[id] ?? table[fallback]
}

function radialGradient(id, base) {
  return `<radialGradient id="${id}" cx="35%" cy="28%" r="80%">
    <stop offset="0" stop-color="${mixColors(base, '#ffffff', 0.35)}"/>
    <stop offset="0.45" stop-color="${base}"/>
    <stop offset="1" stop-color="${darken(base, 0.45)}"/>
  </radialGradient>`
}

// mode:
//   'shaded' → con degradados (vista sencilla)
//   'flat'   → colores lisos; la luz y la textura se añaden después en creatureTexture.js
//   'height' → formas blancas con bordes negros, para calcular el relieve de cada pieza
export function buildCreatureSvg({ parts, colors }, mode = 'shaded') {
  // Cada SVG necesita ids propios para que sus degradados no se mezclen con los de otro.
  const p = `cr${++idCounter}-`
  const isHeight = mode === 'height'
  const c = {
    p,
    main: mode === 'shaded' ? `url(#${p}main)` : isHeight ? '#ffffff' : colors.main,
    second: mode === 'shaded' ? `url(#${p}second)` : isHeight ? '#ffffff' : colors.second,
    mainFlat: isHeight ? '#ffffff' : colors.main,
    secondFlat: isHeight ? '#ffffff' : colors.second,
    backFill: isHeight ? '#b0b0b0' : darken(colors.main, 0.3),
    outline: isHeight ? '#000000' : darken(colors.main, 0.6),
    ink: isHeight ? '#000000' : '#1f1b24',
    iris: isHeight ? '#ffffff' : mixColors(colors.second, '#7a5a20', 0.55),
  }

  const body = pick(BODIES, parts.body, 'biped')
  const limbDraw = pick(LIMBS, parts.limbs, 'legs')
  const backLimbs = body.limbs.filter((l) => l.back)
  const frontLimbs = body.limbs.filter((l) => !l.back)
  const bodyOpacity = body.floating ? 0.9 : 1
  const shadowY = body.floating ? 154 : 149

  const defs = `<defs>
    ${radialGradient(`${p}main`, colors.main)}
    ${radialGradient(`${p}second`, colors.second)}
    ${radialGradient(`${p}bone`, '#e3d8c0')}
    ${radialGradient(`${p}beak`, '#d6a144')}
    ${radialGradient(`${p}eyeDark`, '#3a4458')}
    <radialGradient id="${p}glow">
      <stop offset="0" stop-color="${colors.second}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${colors.second}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${p}torso">${body.torso('')}</clipPath>
  </defs>`

  const torsoAttrs = `fill="${c.main}" stroke="${c.outline}" stroke-width="2" stroke-linejoin="round"`
  const pattern = pick(PATTERNS, parts.pattern, 'none')(body.bbox, c)

  // Orden de dibujo: lo de atrás primero.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CREATURE_SVG_SIZE}" height="${CREATURE_SVG_SIZE}" viewBox="0 0 160 160">
    ${defs}
    ${isHeight ? '' : `<ellipse cx="80" cy="${shadowY}" rx="${body.floating ? 22 : 36}" ry="5" fill="#000000" opacity="${body.floating ? 0.12 : 0.22}"/>`}
    ${body.glow && !isHeight ? `<ellipse cx="80" cy="76" rx="52" ry="58" fill="url(#${p}glow)"/>` : ''}
    ${pick(WINGS, parts.wings, 'none')(body.wings, c)}
    ${pick(TAILS, parts.tail, 'none')(body.tail, c)}
    ${backLimbs.map((l) => limbDraw(l, c, c.backFill)).join('')}
    <g opacity="${bodyOpacity}">
      ${body.neck ? body.neck(torsoAttrs) : ''}
      ${body.torso(torsoAttrs)}
      ${pattern ? `<g clip-path="url(#${p}torso)">${pattern}</g>` : ''}
    </g>
    ${frontLimbs.map((l) => limbDraw(l, c, c.main)).join('')}
    ${pick(HEADS, parts.head, 'none')(body, c)}
    ${body.head ? body.head(torsoAttrs) : ''}
    ${pick(EYES, parts.eyes, 'round')(body.eyes, c)}
    ${pick(MOUTHS, parts.mouth, 'none')(body.mouth, c)}
  </svg>`
}

export function creatureSvgDataUrl(creature, mode) {
  return 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(buildCreatureSvg(creature, mode))
}
