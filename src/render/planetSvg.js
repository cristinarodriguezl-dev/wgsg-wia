// SVG del planeta con volumen: luz arriba a la izquierda y sombra abajo a la derecha.
// Lo usan el editor de planeta (vista previa) y el mundo (como textura de PixiJS).
import { getPlanetLook } from './planetLook.js'
import { darken } from './colors.js'

let idCounter = 0

export function buildPlanetSvg(planet, size = 440) {
  const p = `pl${++idCounter}-`
  const look = getPlanetLook(planet)
  const R = 100
  const n = (value) => (value * R).toFixed(1)

  const land = look.land
    .map((spot) => `<circle cx="${n(spot.x)}" cy="${n(spot.y)}" r="${n(spot.r)}"/>`)
    .join('')
  const trees = look.trees
    .map(
      (tree) =>
        `<circle cx="${n(tree.x)}" cy="${n(tree.y)}" r="4.2" fill="${look.treeColor}"/>
         <circle cx="${(tree.x * R - 1.2).toFixed(1)}" cy="${(tree.y * R - 1.4).toFixed(1)}" r="1.6" fill="#ffffff" opacity="0.18"/>`,
    )
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-110 -110 220 220">
    <defs>
      <clipPath id="${p}clip"><circle r="${R}"/></clipPath>
      <radialGradient id="${p}shade" cx="32%" cy="28%" r="85%">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/>
        <stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/>
        <stop offset="0.8" stop-color="#000000" stop-opacity="0.35"/>
        <stop offset="1" stop-color="#000000" stop-opacity="0.65"/>
      </radialGradient>
      <radialGradient id="${p}halo" r="50%">
        <stop offset="0.86" stop-color="#bfe3ff" stop-opacity="0.35"/>
        <stop offset="1" stop-color="#bfe3ff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle r="110" fill="url(#${p}halo)"/>
    <circle r="${R}" fill="${look.ocean}"/>
    <g clip-path="url(#${p}clip)">
      <g fill="${darken(look.landColor, 0.2)}" transform="translate(1.5 2)">${land}</g>
      <g fill="${look.landColor}">${land}</g>
      ${trees}
      <circle r="${R}" fill="url(#${p}shade)"/>
    </g>
    <circle r="${R}" fill="none" stroke="${look.oceanOutline}" stroke-width="1.5" opacity="0.6"/>
  </svg>`
}

export function planetSvgDataUrl(planet, size) {
  return 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(buildPlanetSvg(planet, size))
}
