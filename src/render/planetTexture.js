import { temperatureLevel } from '../data/planetOptions.js'
import { computeSeaLevel, elevationAt, fbm, iceLatitude, moistureAt, spherePoint } from '../sim/geography.js'

// Genera la imagen del planeta píxel a píxel en un <canvas>, con ruido procedural:
// relieve, costas, biomas según temperatura y vegetación, casquetes de hielo, nubes
// y luz sobre una esfera. Se calcula una sola vez por planeta (no en cada fotograma).

// ---------- Color ----------

const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const clamp01 = (v) => Math.max(0, Math.min(1, v))

const COLORS = {
  deepSea: [18, 46, 92],
  sea: [32, 86, 140],
  shallow: [62, 140, 170],
  sand: [214, 196, 146],
  desert: [196, 160, 98],
  steppe: [160, 150, 88],
  grass: [104, 140, 66],
  forest: [44, 92, 46],
  jungle: [30, 78, 40],
  tundra: [128, 124, 104],
  rock: [118, 104, 90],
  snow: [236, 240, 244],
  ice: [214, 228, 238],
}

function landColor(height, moisture, latitude, planet) {
  const temp = temperatureLevel(planet.temperature) - latitude * 0.55
  const green = clamp01(moisture * 0.6 + (planet.vegetation / 100) * 0.7 - 0.25)

  // Base según el calor: frío = tundra, templado = hierba, caluroso = desierto.
  let base
  if (temp < 0.3) base = mix(COLORS.tundra, COLORS.steppe, temp / 0.3)
  else if (temp < 0.65) base = mix(COLORS.steppe, COLORS.desert, clamp01((temp - 0.45) / 0.2))
  else base = mix(COLORS.desert, COLORS.sand, clamp01((temp - 0.65) / 0.35) * 0.4)

  // La vegetación cubre esa base: hierba y después bosque (o selva si hace calor).
  const forestColor = temp > 0.6 ? COLORS.jungle : COLORS.forest
  let color = mix(base, COLORS.grass, clamp01(green * 1.6))
  color = mix(color, forestColor, clamp01((green - 0.45) * 2))

  // Montañas: roca y nieve en las cumbres.
  color = mix(color, COLORS.rock, clamp01((height - 0.55) * 4))
  color = mix(color, COLORS.snow, clamp01((height - 0.8) * 6 + (0.35 - temp) * 2) * (height > 0.6 ? 1 : 0))
  return color
}

// ---------- Dibujo ----------

const LIGHT = (() => {
  const v = [-0.55, -0.55, 0.63]
  const l = Math.hypot(...v)
  return v.map((c) => c / l)
})()

export function drawPlanet(canvas, planet, size) {
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  const data = image.data
  const seed = planet.seed ?? 1
  const seaLevel = computeSeaLevel({ ...planet, seed })
  const radius = size / 2 - 6 // margen para el halo de la atmósfera
  const center = size / 2

  // Primero las alturas, para poder calcular el relieve (luz y sombra de las montañas).
  const heights = new Float32Array(size * size)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px - center) / radius
      const y = (py - center) / radius
      if (x * x + y * y > 1) continue
      heights[py * size + px] = elevationAt(...spherePoint(x, y), seed)
    }
  }

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const i = (py * size + px) * 4
      const x = (px - center) / radius
      const y = (py - center) / radius
      const r2 = x * x + y * y

      if (r2 > 1) {
        // Halo de la atmósfera fuera del borde.
        const d = Math.sqrt(r2) - 1
        const glow = clamp01(1 - d * radius / 6)
        data[i] = 140
        data[i + 1] = 190
        data[i + 2] = 255
        data[i + 3] = glow * glow * 120
        continue
      }

      const [sx, sy, sz] = spherePoint(x, y)
      const h = heights[py * size + px]
      const latitude = Math.abs(sy)
      const iceLat = iceLatitude(planet.temperature, sx, sy, sz, seed)
      let color
      let bump = 0

      if (h < seaLevel) {
        const depth = clamp01((seaLevel - h) / 0.15)
        color = depth < 0.15 ? mix(COLORS.shallow, COLORS.sea, depth / 0.15) : mix(COLORS.sea, COLORS.deepSea, (depth - 0.15) / 0.85)
        if (latitude > iceLat + 0.06) color = COLORS.ice
      } else {
        const landHeight = clamp01((h - seaLevel) / (1 - seaLevel) * 1.8)
        const moisture = moistureAt(sx, sy, sz, seed)
        color = landColor(landHeight, moisture, latitude, planet)
        if (latitude > iceLat) color = COLORS.ice
        // Relieve: compara con el vecino de arriba a la izquierda.
        const prev = heights[Math.max(0, py - 1) * size + Math.max(0, px - 1)] || h
        bump = (h - prev) * (latitude > iceLat ? 4 : 9)
      }

      // Nubes finas.
      const cloud = clamp01((fbm(sx * 2.6 + 40, sy * 5.5, sz * 2.6, seed + 900, 4) - 0.58) * 3.2)
      color = mix(color, [245, 247, 250], cloud * 0.75)

      // Luz sobre la esfera, con un poco de luz ambiente para que el lado oscuro se vea.
      const lambert = Math.max(0, sx * LIGHT[0] + sy * LIGHT[1] + sz * LIGHT[2])
      const light = clamp01(0.18 + lambert * 0.95 + bump)
      // Atmósfera: borde azulado.
      const rim = Math.pow(1 - sz, 3)
      data[i] = lerp(color[0] * light, 120, rim * 0.5)
      data[i + 1] = lerp(color[1] * light, 170, rim * 0.5)
      data[i + 2] = lerp(color[2] * light, 240, rim * 0.6)
      data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return { radius }
}
