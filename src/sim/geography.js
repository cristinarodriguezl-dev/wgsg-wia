import { temperatureLevel } from '../data/planetOptions.js'

// Geografía del planeta: relieve, humedad, hielo y dónde hay tierra firme.
// No usa nada de la pantalla, así que la usan tanto el dibujo del planeta como la simulación.
// Las coordenadas son las del disco visible del planeta: x e y entre -1 y 1 (radio 1).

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
export function spherePoint(x, y) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
  return [x, y, z]
}

export function elevationAt(x, y, z, seed) {
  // Se "deforma" el punto con otro ruido para que las costas no sean redondeadas.
  const warp = fbm(x * 1.5 + 7, y * 1.5, z * 1.5, seed + 99, 3) - 0.5
  return fbm(x * 1.7 + warp, y * 1.7 - warp, z * 1.7 + warp, seed, 6)
}

export function moistureAt(x, y, z, seed) {
  return fbm(x * 2.2 + 13, y * 2.2, z * 2.2, seed + 500, 4)
}

// Nivel del mar: el valor de altura que deja bajo el agua el % elegido.
export function computeSeaLevel(planet) {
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
export function iceLatitude(celsius, x, y, z, seed) {
  const edge = (fbm(x * 3 + 3, y * 3, z * 3, seed + 300, 4) - 0.5) * 0.35
  return 0.98 - (1 - temperatureLevel(celsius)) * 0.62 + edge
}

const clamp = (v) => Math.max(0, Math.min(1, v))

// Información del terreno en un punto: si es tierra firme y lo fértil que es (0 a 1).
// La fertilidad depende de la humedad, la vegetación elegida y lo templado del clima.
export function terrainAt(planet, x, y, seaLevel = computeSeaLevel(planet)) {
  const seed = planet.seed ?? 1
  if (x * x + y * y >= 1) return { land: false, fertility: 0, height: 0, temp: 0 }
  const point = spherePoint(x, y)
  const h = elevationAt(...point, seed)
  const iceLat = iceLatitude(planet.temperature, ...point, seed)
  const land = h > seaLevel + 0.01 && Math.abs(y) < iceLat - 0.05
  const temp = temperatureLevel(planet.temperature) - Math.abs(y) * 0.55
  if (!land) return { land: false, fertility: 0, height: 0, temp }
  const mildness = 1 - Math.abs(temp - 0.5) * 1.6
  const moisture = moistureAt(...point, seed)
  const height = clamp(((h - seaLevel) / (1 - seaLevel)) * 1.8)
  const fertility = clamp(0.15 + moisture * 0.45 + (planet.vegetation / 100) * 0.4 + mildness * 0.25 - Math.max(0, height - 0.55) * 1.5 - 0.25)
  // height: altura sobre el mar (0 a 1); temp: calor de 0 (frío) a 1 (calor).
  return { land: true, fertility, height, temp }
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
