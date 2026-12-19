import { temperatureLevel } from '../data/planetOptions.js'

// Genera la imagen del planeta píxel a píxel en un <canvas>, con ruido procedural:
// relieve, costas, biomas según temperatura y vegetación, casquetes de hielo, nubes
// y luz sobre una esfera. Se calcula una sola vez por planeta (no en cada fotograma).

// ---------- Ruido ----------

function hash3(x, y, z, seed) {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

const smooth = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t

export function valueNoise3(x, y, z, seed) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  const tx = smooth(x - xi)
  const ty = smooth(y - yi)
  const tz = smooth(z - zi)
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, seed)
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), tx), lerp(c(0, 1, 0), c(1, 1, 0), tx), ty),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), tx), lerp(c(0, 1, 1), c(1, 1, 1), tx), ty),
    tz,
  )
}

// Suma de varias capas de ruido (de grande a pequeño) para que parezca natural.
export function fbm(x, y, z, seed, octaves) {
  let total = 0
  let amplitude = 0.5
  let frequency = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    total += valueNoise3(x * frequency, y * frequency, z * frequency, seed + i * 31) * amplitude
    norm += amplitude
    amplitude *= 0.5
    frequency *= 2.03
  }
  return total / norm
}

// ---------- Geografía ----------

// Punto de la esfera visible a partir de un punto del disco (x, y entre -1 y 1).
function spherePoint(x, y) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
  return [x, y, z]
}

function elevationAt(x, y, z, seed) {
  // Se "deforma" el punto con otro ruido para que las costas no sean redondeadas.
  const warp = fbm(x * 1.5 + 7, y * 1.5, z * 1.5, seed + 99, 3) - 0.5
  return fbm(x * 1.7 + warp, y * 1.7 - warp, z * 1.7 + warp, seed, 6)
}

function moistureAt(x, y, z, seed) {
  return fbm(x * 2.2 + 13, y * 2.2, z * 2.2, seed + 500, 4)
}

// Nivel del mar: el valor de altura que deja bajo el agua el % elegido.
function computeSeaLevel(planet) {
  const samples = []
  for (let i = -1; i <= 1; i += 0.04) {
    for (let j = -1; j <= 1; j += 0.04) {
      if (i * i + j * j < 1) samples.push(elevationAt(...spherePoint(i, j), planet.seed))
    }
  }
  samples.sort((a, b) => a - b)
  const index = Math.min(samples.length - 1, Math.floor((planet.water / 100) * samples.length))
  return planet.water >= 100 ? 2 : samples[index]
}

// Latitud a partir de la que hay hielo (0 = ecuador, 1 = polo).
// El borde se deforma con ruido para que el casquete no sea una línea recta.
function iceLatitude(celsius, x, y, z, seed) {
  const edge = (fbm(x * 3 + 3, y * 3, z * 3, seed + 300, 4) - 0.5) * 0.35
  return 0.98 - (1 - temperatureLevel(celsius)) * 0.62 + edge
}

// ---------- Color ----------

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

// Puntos sobre tierra firme (sin hielo) bien separados entre sí, para colocar zonas.
// Coordenadas en "unidad": el planeta tiene radio 1.
export function getLandPoints(planet, count) {
  const seed = planet.seed ?? 1
  const seaLevel = computeSeaLevel({ ...planet, seed })
  const candidates = []
  // Espiral de puntos repartidos por el disco visible (sin acercarse al borde).
  for (let k = 0; k < 400; k++) {
    const r = 0.78 * Math.sqrt((k + 0.5) / 400)
    const angle = k * 2.39996
    const x = Math.cos(angle) * r
    const y = Math.sin(angle) * r
    const point = spherePoint(x, y)
    const h = elevationAt(...point, seed)
    const iceLat = iceLatitude(planet.temperature, ...point, seed)
    if (h > seaLevel + 0.01 && Math.abs(y) < iceLat - 0.05) candidates.push({ x, y })
  }
  const points = []
  let minDistance = 0.45
  while (points.length < count && minDistance > 0.02) {
    for (const candidate of candidates) {
      if (points.length >= count) break
      if (points.every((p) => Math.hypot(p.x - candidate.x, p.y - candidate.y) > minDistance)) {
        points.push(candidate)
      }
    }
    minDistance *= 0.7
  }
  // Si casi no hay tierra (todo agua), se reparten igualmente.
  while (points.length < count) {
    const angle = points.length * 2.1
    points.push({ x: Math.cos(angle) * 0.4, y: Math.sin(angle) * 0.4 })
  }
  return points
}
