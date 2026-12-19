// Calcula cómo se ve el planeta a partir de las barras del editor.
// Devuelve formas en coordenadas "unidad" (el planeta tiene radio 1),
// para que el editor (SVG) y el mundo (PixiJS) dibujen lo mismo.
import { mixColors, darken } from './colors.js'

// Centros fijos de los continentes, para que el planeta no cambie al azar.
const LAND_SPOTS = [
  { x: -0.35, y: -0.3, size: 1 },
  { x: 0.4, y: -0.15, size: 0.9 },
  { x: -0.1, y: 0.4, size: 1.1 },
  { x: 0.5, y: 0.45, size: 0.6 },
  { x: -0.6, y: 0.25, size: 0.7 },
  { x: 0.05, y: -0.65, size: 0.6 },
  { x: 0.1, y: 0.05, size: 0.8 },
]

export function getPlanetLook({ water, temperature, vegetation }) {
  const landFraction = 1 - water / 100

  // Color de la tierra: frío = nieve, templado = verde, caluroso = arena.
  const t = temperature / 100
  const baseLand =
    t < 0.5
      ? mixColors('#eef4f7', '#a6d98f', t * 2)
      : mixColors('#a6d98f', '#ecd28f', (t - 0.5) * 2)
  const landColor = mixColors(baseLand, '#6fbf6a', (vegetation / 100) * 0.5)

  const land = LAND_SPOTS.map((spot) => ({
    x: spot.x,
    y: spot.y,
    r: 0.08 + 0.42 * Math.sqrt(landFraction) * spot.size,
  }))

  // Árboles: más vegetación, más árboles. Se colocan sobre los continentes.
  const treeCount = Math.round((vegetation / 100) * 14 * Math.min(1, landFraction * 2))
  const trees = []
  for (let i = 0; i < treeCount; i++) {
    const spot = land[i % land.length]
    const angle = i * 2.4
    const distance = spot.r * 0.5
    trees.push({ x: spot.x + Math.cos(angle) * distance, y: spot.y + Math.sin(angle) * distance })
  }

  const ocean = mixColors('#7cc6f2', '#a9dcf5', 1 - t)

  return {
    ocean,
    oceanOutline: darken(ocean, 0.25),
    land,
    landColor,
    trees,
    treeColor: darken('#6fbf6a', 0.15),
  }
}

// Puntos sobre tierra firme donde colocar criaturas en el mundo.
export function getLandPoints(planet, count) {
  const { land } = getPlanetLook(planet)
  const points = []
  for (let i = 0; i < count; i++) {
    const spot = land[i % land.length]
    const angle = i * 1.7 + 0.5
    const distance = spot.r * 0.45
    let x = spot.x + Math.cos(angle) * distance
    let y = spot.y + Math.sin(angle) * distance
    // Que no queden fuera del planeta.
    const length = Math.hypot(x, y)
    if (length > 0.8) {
      x = (x / length) * 0.8
      y = (y / length) * 0.8
    }
    points.push({ x, y })
  }
  return points
}
