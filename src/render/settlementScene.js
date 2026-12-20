// Vista de un asentamiento desde arriba en diagonal (isométrica): el terreno de alrededor
// en casillas, los árboles, las chozas, los campos y la plaza con la hoguera.
// Se pinta en un canvas grande una sola vez (y otra vez si cambia el número de chozas);
// los habitantes se mueven encima con PixiJS.
import { computeSeaLevel, terrainAt, valueNoise3 } from '../sim/geography.js'

export const MAP_SIZE = 56 // casillas por lado
export const TILE_W = 32
export const TILE_H = 16
export const CANVAS_W = MAP_SIZE * TILE_W
export const CANVAS_H = MAP_SIZE * TILE_H + 60 // margen arriba para árboles y chozas
const TOP = 60
const SPAN = 0.14 // trozo del planeta que se ve (en radios del planeta)
// Claro alrededor de la plaza (en casillas): ahí no hay árboles y ahí se construye.
// Es fijo, así el terreno se pinta una sola vez aunque el asentamiento crezca.
export const CLEAR_RADIUS = 12

const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const rgb = (c, k = 1) => `rgb(${Math.round(c[0] * k)}, ${Math.round(c[1] * k)}, ${Math.round(c[2] * k)})`
const clamp01 = (v) => Math.max(0, Math.min(1, v))

// Centro de una casilla en el canvas.
export function tileToScreen(i, j) {
  return { x: (i - j) * (TILE_W / 2) + CANVAS_W / 2, y: (i + j) * (TILE_H / 2) + TOP + TILE_H / 2 }
}

// Lo contrario: de un punto del canvas a la casilla que hay debajo.
export function screenToTile(x, y) {
  const a = (x - CANVAS_W / 2) / (TILE_W / 2)
  const b = (y - TOP - TILE_H / 2) / (TILE_H / 2)
  return { i: Math.round((a + b) / 2), j: Math.round((b - a) / 2) }
}

function seededRandom(seed) {
  let value = seed >>> 0 || 1
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

// ---------- Terreno ----------

// Calcula qué hay en cada casilla: agua, roca, arena, hierba o bosque.
export function buildTerrain(settlement, planet) {
  const seed = planet.seed ?? 1
  const seaLevel = computeSeaLevel(planet)
  const tiles = []
  for (let j = 0; j < MAP_SIZE; j++) {
    for (let i = 0; i < MAP_SIZE; i++) {
      // La casilla (i, j) corresponde a un punto del planeta cerca del asentamiento.
      const u = (i - MAP_SIZE / 2) / MAP_SIZE
      const v = (j - MAP_SIZE / 2) / MAP_SIZE
      const x = settlement.x + (u - v) * SPAN * 0.7
      const y = settlement.y + (u + v) * SPAN * 0.7
      const t = terrainAt(planet, x, y, seaLevel)
      // Ruido pequeño para que haya claros y bosquecillos.
      const local = valueNoise3(i * 0.18, j * 0.18, 3.3, seed + settlement.id)
      const detail = valueNoise3(i * 0.5, j * 0.5, 7.7, seed + 11)
      let type
      if (!t.land) type = t.temp < 0.12 ? 'ice' : 'water'
      else if (t.temp < 0.1) type = 'snow'
      else if (t.height > 0.6) type = 'rock'
      else if (t.fertility < 0.18 + detail * 0.08) type = 'sand'
      else if (local + t.fertility * 0.5 > 0.95) type = 'forest'
      else type = 'grass'
      tiles.push({ i, j, type, fertility: t.fertility, temp: t.temp, shade: detail, patch: local })
    }
  }
  // La plaza siempre en tierra: si el centro cae en agua, se convierte en tierra.
  const center = tiles[(MAP_SIZE / 2) * MAP_SIZE + MAP_SIZE / 2]
  if (center.type === 'water' || center.type === 'ice') center.type = 'grass'
  return tiles
}

const touchesWater = (tiles, t) =>
  [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => tileAt(tiles, t.i + a, t.j + b)?.type === 'water')

const tileAt = (tiles, i, j) => (i >= 0 && j >= 0 && i < MAP_SIZE && j < MAP_SIZE ? tiles[j * MAP_SIZE + i] : null)

// ---------- Distribución del asentamiento ----------

// Coloca chozas alrededor de la plaza (una por cada 4 habitantes) y campos más afuera.
// Siempre en el mismo orden, así al crecer solo se añaden cosas nuevas.
export function buildLayout(tiles, settlement) {
  const c = MAP_SIZE / 2
  const huts = []
  const fields = []
  const hutCount = Math.min(40, Math.max(2, Math.ceil(settlement.population / 4)))
  const fieldCount = settlement.stage === 'camp' ? 0 : Math.min(18, Math.ceil(settlement.population / 8))
  const used = new Set()
  const key = (i, j) => i * 1000 + j
  // Solo se construye en la tierra a la que se llega andando desde la plaza.
  const walkable = (t) => t && t.type !== 'water' && t.type !== 'ice' && t.type !== 'rock'
  const reachable = new Set([key(c, c)])
  const queue = [[c, c]]
  while (queue.length) {
    const [i, j] = queue.pop()
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(i + a, j + b)
      if (!reachable.has(k) && walkable(tileAt(tiles, i + a, j + b))) {
        reachable.add(k)
        queue.push([i + a, j + b])
      }
    }
  }
  const free = (i, j) => reachable.has(key(i, j)) && !used.has(key(i, j))
  // Plaza de 3x3 casillas.
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) used.add(key(c + di, c + dj))

  // Espiral de casillas alrededor del centro.
  const ring = []
  for (let r = 2; r <= CLEAR_RADIUS; r++) {
    for (let di = -r; di <= r; di++) {
      for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) === r) ring.push([c + di, c + dj, r])
      }
    }
  }
  // Pozo y altar junto a la plaza (con su casilla de delante libre para ponerse a usarlos).
  const spotNear = (preferred) => {
    for (const [i, j] of [preferred, ...ring]) {
      if (free(i, j) && free(i, j + 1)) {
        used.add(key(i, j))
        used.add(key(i, j + 1))
        return { i, j }
      }
    }
    return null
  }
  const well = spotNear([c - 2, c - 1])
  // El altar solo aparece cuando la especie ya conoce al jugador (paso 4: relación con el dios).
  const shrine = settlement.knowsGod ? spotNear([c + 1, c - 3]) : null
  // El templo, cuando te lo construyen (también mientras lo levantan).
  const temple = settlement.knowsGod && (settlement.temple || settlement.effects?.build) ? spotNear([c + 3, c - 1]) : null

  // Casas: una casilla libre con otra libre delante de la puerta (que mira hacia abajo a la izquierda), dejando calles.
  for (const [i, j] of ring) {
    if (huts.length >= hutCount) break
    if ((i + j) % 2 !== 0 || (i % 3 === 0 && j % 3 === 0)) continue
    if (free(i, j) && free(i, j + 1)) {
      huts.push({ i, j })
      used.add(key(i, j))
    }
  }
  // Campos de 2x2 en tierra fértil, más lejos que las chozas.
  const farthestHut = huts.reduce((m, h) => Math.max(m, Math.abs(h.i - c), Math.abs(h.j - c)), 2)
  for (const [i, j, r] of ring) {
    if (fields.length >= fieldCount) break
    if (r < farthestHut + 2 || r > CLEAR_RADIUS - 1 || i % 3 !== 0 || j % 3 !== 0) continue
    const cells = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]
    if (cells.every(([a, b]) => free(a, b) && tileAt(tiles, a, b).type !== 'sand')) {
      fields.push({ i, j })
      cells.forEach(([a, b]) => used.add(key(a, b)))
    }
  }
  return { huts, fields, well, shrine, temple, used, center: { i: c, j: c } }
}

// ---------- Dibujo ----------

const COLORS = {
  water: [64, 124, 150],
  deepWater: [36, 80, 118],
  ice: [210, 224, 232],
  snow: [226, 230, 232],
  rock: [128, 118, 104],
  sand: [196, 172, 120],
  dryGrass: [156, 146, 88],
  grass: [96, 136, 64],
  forest: [70, 110, 52],
  dirt: [150, 118, 82],
  field: [128, 96, 58],
}

function groundColor(tile) {
  switch (tile.type) {
    case 'water':
      return COLORS.water
    case 'ice':
      return COLORS.ice
    case 'snow':
      return COLORS.snow
    case 'rock':
      return COLORS.rock
    case 'sand':
      return COLORS.sand
    default: {
      const green = tile.type === 'forest' ? COLORS.forest : COLORS.grass
      return mix(COLORS.dryGrass, green, clamp01(tile.fertility * 1.5))
    }
  }
}

function diamond(ctx, x, y, w = TILE_W, h = TILE_H) {
  ctx.beginPath()
  ctx.moveTo(x, y - h / 2)
  ctx.lineTo(x + w / 2, y)
  ctx.lineTo(x, y + h / 2)
  ctx.lineTo(x - w / 2, y)
  ctx.closePath()
}

// Terreno: suelo, agua, detalles, árboles, rocas y la plaza con la hoguera.
// No depende de cuántas casas o campos haya, así que se pinta una sola vez.
export function drawTerrain(canvas, tiles, settlement, planet) {
  canvas.width = CANVAS_W
  canvas.height = CANVAS_H
  const ctx = canvas.getContext('2d')
  const random = seededRandom(settlement.id * 7919 + (planet.seed ?? 1))
  ctx.fillStyle = '#16141b'
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

  const center = { i: MAP_SIZE / 2, j: MAP_SIZE / 2 }
  const isPlaza = (t) => Math.abs(t.i - center.i) <= 1 && Math.abs(t.j - center.j) <= 1
  // En el claro no hay árboles (se han talado), para que no tapen a los habitantes.
  const nearVillage = (t) => Math.max(Math.abs(t.i - center.i), Math.abs(t.j - center.j)) <= CLEAR_RADIUS + 1

  // 1) Suelo: casillas con un poco de variación de color, ligeramente más grandes para que no se vean juntas.
  for (const t of tiles) {
    const { x, y } = tileToScreen(t.i, t.j)
    let color = groundColor(t.type === 'forest' && nearVillage(t) ? { ...t, type: 'grass' } : t)
    const k = t.type === 'water' ? 1 : 0.86 + t.shade * 0.12 + t.patch * 0.1
    if (t.type === 'water') {
      // Más oscura cuanto más lejos de la orilla.
      let near = 0
      for (let d = 1; d <= 3 && !near; d++) {
        for (const [a, b] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
          const n = tileAt(tiles, t.i + a, t.j + b)
          if (n && n.type !== 'water') near = 4 - d
        }
      }
      color = mix(COLORS.deepWater, COLORS.water, near / 3)
    } else if (t.type !== 'sand' && touchesWater(tiles, t)) {
      color = mix(color, COLORS.sand, 0.65)
    }
    if (isPlaza(t)) color = mix(color, COLORS.dirt, 0.75)
    ctx.fillStyle = rgb(color, k)
    diamond(ctx, x, y, TILE_W + 1.5, TILE_H + 1)
    ctx.fill()
  }

  // Motas de hierba y tierra para que el suelo no se vea liso; brillos en el agua.
  for (const t of tiles) {
    const { x, y } = tileToScreen(t.i, t.j)
    if (t.type === 'water') {
      if (random() < 0.25) {
        ctx.strokeStyle = 'rgba(220, 235, 245, 0.18)'
        ctx.lineWidth = 1
        const ox = (random() - 0.5) * TILE_W * 0.5
        ctx.beginPath()
        ctx.moveTo(x + ox - 4, y)
        ctx.lineTo(x + ox + 4, y)
        ctx.stroke()
      }
      continue
    }
    for (let n = 0; n < 5; n++) {
      const px = x + (random() - 0.5) * TILE_W * 0.7
      const py = y + (random() - 0.5) * TILE_H * 0.6
      ctx.fillStyle = random() < 0.5 ? 'rgba(255, 250, 210, 0.1)' : 'rgba(20, 30, 10, 0.12)'
      ctx.fillRect(px, py, 2, 1)
    }
  }

  // 2) Orillas: espuma clara donde el agua toca tierra.
  ctx.strokeStyle = 'rgba(230, 240, 245, 0.35)'
  ctx.lineWidth = 1.5
  for (const t of tiles) {
    if (t.type !== 'water') continue
    const { x, y } = tileToScreen(t.i, t.j)
    const neighbours = [[0, -1, [x, y - TILE_H / 2, x + TILE_W / 2, y]], [1, 0, [x + TILE_W / 2, y, x, y + TILE_H / 2]], [0, 1, [x, y + TILE_H / 2, x - TILE_W / 2, y]], [-1, 0, [x - TILE_W / 2, y, x, y - TILE_H / 2]]]
    for (const [di, dj, [x1, y1, x2, y2]] of neighbours) {
      const n = tileAt(tiles, t.i + di, t.j + dj)
      if (n && n.type !== 'water' && n.type !== 'ice') {
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
      }
    }
  }

  // Detalles del suelo: charcos, calvas de tierra, piedrecitas, matas y flores.
  for (const t of tiles) {
    if (t.type === 'water' || t.type === 'ice') continue
    if (isPlaza(t)) continue
    const { x, y } = tileToScreen(t.i, t.j)
    const ox = () => x + (random() - 0.5) * TILE_W * 0.6
    const oy = () => y + (random() - 0.5) * TILE_H * 0.5
    const grassy = t.type === 'grass' || t.type === 'forest'
    if (grassy && !nearVillage(t) && random() < 0.012 + t.fertility * 0.012) drawPuddle(ctx, ox(), oy(), 5 + random() * 8, random)
    if (grassy && random() < 0.04) drawDirtPatch(ctx, ox(), oy(), 4 + random() * 6)
    if (random() < (t.type === 'sand' || t.type === 'rock' ? 0.5 : 0.12)) drawPebbles(ctx, ox(), oy(), random)
    if (grassy && random() < 0.35) drawTuft(ctx, ox(), oy(), random, t.fertility)
    if (grassy && random() < 0.05 + t.fertility * 0.05) drawFlowers(ctx, ox(), oy(), random)
  }

  // Objetos con altura, de atrás hacia delante: árboles, rocas y la hoguera.
  const objects = []
  for (const t of tiles) {
    const cleared = nearVillage(t)
    if (t.type === 'forest' && !cleared) objects.push({ depth: t.i + t.j, draw: () => drawTree(ctx, t, random, 2) })
    else if (t.type === 'grass' && !cleared && random() < 0.03 + t.fertility * 0.04) objects.push({ depth: t.i + t.j, draw: () => drawTree(ctx, t, random, 1) })
    else if (t.type === 'rock' && random() < 0.25) objects.push({ depth: t.i + t.j, draw: () => drawRock(ctx, t, random) })
    else if (t.type !== 'water' && t.type !== 'ice' && !cleared && random() < 0.012) objects.push({ depth: t.i + t.j, draw: () => drawRock(ctx, t, random) })
    else if (t.type === 'grass' && !cleared && random() < 0.03 + t.fertility * 0.03) objects.push({ depth: t.i + t.j, draw: () => drawShrub(ctx, t, random) })
  }
  objects.push({ depth: center.i + center.j, draw: () => drawCampfire(ctx, center) })
  objects.sort((a, b) => a.depth - b.depth).forEach((o) => o.draw())

  return canvas
}

// Lo que cambia al crecer: campos de cultivo y la tierra pisada delante de cada puerta.
// Se pinta en un canvas transparente encima del terreno; es rápido de repintar.
export function drawBuildings(canvas, layout) {
  if (canvas.width !== CANVAS_W) {
    canvas.width = CANVAS_W
    canvas.height = CANVAS_H
  }
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
  for (const h of layout.huts) {
    const { x, y } = tileToScreen(h.i, h.j + 1)
    ctx.fillStyle = 'rgba(150, 118, 82, 0.7)'
    diamond(ctx, x, y, TILE_W * 0.8, TILE_H * 0.8)
    ctx.fill()
  }
  for (const f of layout.fields) {
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const { x, y } = tileToScreen(f.i + a, f.j + b)
      ctx.fillStyle = rgb(COLORS.field)
      diamond(ctx, x, y, TILE_W + 1.5, TILE_H + 1)
      ctx.fill()
    }
    // Surcos.
    ctx.strokeStyle = 'rgba(70, 50, 28, 0.55)'
    ctx.lineWidth = 1
    for (let s = 0; s < 6; s++) {
      const a = tileToScreen(f.i + s / 3 - 0.45, f.j - 0.45)
      const b = tileToScreen(f.i + s / 3 - 0.45, f.j + 1.45)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    // Brotes: cada campo tiene siempre los mismos (azar con su posición como semilla).
    const random = seededRandom(f.i * 131 + f.j * 7 + 1)
    ctx.fillStyle = 'rgba(120, 160, 70, 0.9)'
    for (let s = 0; s < 14; s++) {
      const p = tileToScreen(f.i - 0.4 + random() * 1.8, f.j - 0.4 + random() * 1.8)
      ctx.fillRect(p.x - 1, p.y - 2, 2, 2)
    }
  }
  return canvas
}

// Árbol: copa irregular hecha de muchos racimos de hojas, cada uno con su luz y su sombra,
// y un color algo distinto en cada árbol. En climas fríos, abetos de varias capas.
const LEAF_TONES = [
  [86, 122, 62],
  [72, 108, 58],
  [104, 128, 64],
  [62, 98, 60],
  [118, 132, 70],
]

function drawTree(ctx, tile, random, count) {
  const cold = tile.temp < 0.3
  for (let n = 0; n < count; n++) {
    const { x, y } = tileToScreen(tile.i + (random() - 0.5) * 0.7, tile.j + (random() - 0.5) * 0.7)
    const size = 6 + random() * 6
    // Sombra en el suelo, alargada hacia abajo a la derecha (la luz viene de arriba a la izquierda).
    ctx.fillStyle = 'rgba(10, 20, 5, 0.25)'
    ctx.beginPath()
    ctx.ellipse(x + size * 0.6, y + 1, size * 1.1, size * 0.4, 0.15, 0, Math.PI * 2)
    ctx.fill()
    if (cold) drawFir(ctx, x, y, size, random)
    else drawLeafy(ctx, x, y, size, random)
  }
}

function drawLeafy(ctx, x, y, size, random) {
  // Tronco con dos ramas.
  const trunk = ctx.createLinearGradient(x - 2, 0, x + 2, 0)
  trunk.addColorStop(0, '#7a5a3c')
  trunk.addColorStop(1, '#3e2b1c')
  ctx.strokeStyle = trunk
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.max(1.6, size * 0.22)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + (random() - 0.5) * 2, y - size * 1.1)
  ctx.stroke()
  ctx.lineWidth = Math.max(1, size * 0.12)
  ctx.beginPath()
  ctx.moveTo(x, y - size * 0.7)
  ctx.lineTo(x - size * 0.45, y - size * 1.2)
  ctx.moveTo(x, y - size * 0.8)
  ctx.lineTo(x + size * 0.5, y - size * 1.25)
  ctx.stroke()

  const base = LEAF_TONES[Math.floor(random() * LEAF_TONES.length)]
  const cx = x
  const cy = y - size * 1.55
  const clumps = 11 + Math.floor(random() * 6)
  // Primero los racimos de atrás (más oscuros), luego los de delante y arriba (más claros).
  const list = []
  for (let k = 0; k < clumps; k++) {
    const angle = random() * Math.PI * 2
    const dist = Math.sqrt(random()) * size * 0.75
    list.push({ px: cx + Math.cos(angle) * dist * 1.1, py: cy + Math.sin(angle) * dist * 0.85, r: size * (0.32 + random() * 0.22) })
  }
  list.sort((p, q) => q.py - p.py + (p.px - q.px) * 0.3)
  for (const { px, py, r } of list) {
    // Cuánta luz recibe: más arriba y a la izquierda, más luz.
    const light = Math.max(0, Math.min(1, 0.55 - (py - cy) / (size * 1.4) - (px - cx) / (size * 2.2)))
    const k = 0.62 + light * 0.6
    const g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.1, px, py, r)
    g.addColorStop(0, `rgb(${Math.min(255, base[0] * k * 1.25)}, ${Math.min(255, base[1] * k * 1.22)}, ${base[2] * k})`)
    g.addColorStop(1, `rgb(${base[0] * k * 0.6}, ${base[1] * k * 0.62}, ${base[2] * k * 0.6})`)
    ctx.fillStyle = g
    ctx.beginPath()
    // Contorno un poco irregular (no un círculo perfecto).
    const points = 7
    for (let q = 0; q <= points; q++) {
      const t = (q / points) * Math.PI * 2
      const rr = r * (0.82 + random() * 0.3)
      const qx = px + Math.cos(t) * rr
      const qy = py + Math.sin(t) * rr * 0.9
      if (q === 0) ctx.moveTo(qx, qy)
      else ctx.lineTo(qx, qy)
    }
    ctx.closePath()
    ctx.fill()
  }
  // Algunas hojas sueltas con brillo.
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = 'rgba(210, 230, 150, 0.35)'
    ctx.fillRect(cx - size * 0.6 + random() * size * 0.8, cy - size * 0.6 + random() * size * 0.6, 1.2, 1.2)
  }
}

function drawFir(ctx, x, y, size, random) {
  ctx.fillStyle = '#4a3322'
  ctx.fillRect(x - 1, y - size * 0.6, 2, size * 0.6)
  const tiers = 4
  const height = size * 2.8
  for (let k = 0; k < tiers; k++) {
    const top = y - size * 0.4 - height * ((k + 1) / tiers)
    const bottom = y - size * 0.3 - height * (k / tiers) * 0.92
    const w = size * (1 - k / (tiers + 1)) * 0.95
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0)
    g.addColorStop(0, '#5d8660')
    g.addColorStop(0.5, '#3a5f44')
    g.addColorStop(1, '#22392b')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(x, top)
    const steps = 6
    for (let q = 0; q <= steps; q++) {
      const t = q / steps
      const px = x + w - t * w * 2
      const py = bottom + (q % 2 ? -1.5 : 0) + (random() - 0.5)
      ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
  }
}

function drawPuddle(ctx, x, y, r, random) {
  ctx.fillStyle = 'rgba(60, 50, 30, 0.35)'
  blob(ctx, x, y + 0.5, r * 1.15, r * 0.5, random)
  ctx.fill()
  const g = ctx.createLinearGradient(x - r, y - r * 0.4, x + r, y + r * 0.4)
  g.addColorStop(0, '#9fb9c4')
  g.addColorStop(1, '#4d6f80')
  ctx.fillStyle = g
  blob(ctx, x, y, r, r * 0.42, random)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(x - r * 0.4, y - r * 0.12)
  ctx.lineTo(x + r * 0.1, y - r * 0.18)
  ctx.stroke()
}

function blob(ctx, x, y, rx, ry, random) {
  ctx.beginPath()
  const n = 9
  for (let q = 0; q <= n; q++) {
    const t = (q / n) * Math.PI * 2
    const k = 0.8 + random() * 0.35
    const px = x + Math.cos(t) * rx * k
    const py = y + Math.sin(t) * ry * k
    if (q === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function drawDirtPatch(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, 'rgba(130, 100, 64, 0.55)')
  g.addColorStop(1, 'rgba(130, 100, 64, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(x, y, r * 1.6, r * 0.7, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawPebbles(ctx, x, y, random) {
  const count = 1 + Math.floor(random() * 3)
  for (let k = 0; k < count; k++) {
    const px = x + (random() - 0.5) * 6
    const py = y + (random() - 0.5) * 3
    const r = 0.8 + random() * 1.4
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
    ctx.beginPath()
    ctx.ellipse(px + 0.6, py + 0.5, r, r * 0.55, 0, 0, Math.PI * 2)
    ctx.fill()
    const tone = 130 + random() * 60
    ctx.fillStyle = `rgb(${tone}, ${tone * 0.96}, ${tone * 0.9})`
    ctx.beginPath()
    ctx.ellipse(px, py, r, r * 0.65, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawTuft(ctx, x, y, random, fertility) {
  const g = 90 + fertility * 50
  ctx.strokeStyle = `rgba(${g * 0.75}, ${g}, ${g * 0.5}, 0.8)`
  ctx.lineWidth = 0.7
  for (let k = 0; k < 4; k++) {
    ctx.beginPath()
    ctx.moveTo(x + k - 1.5, y)
    ctx.lineTo(x + k - 1.5 + (random() - 0.5) * 3, y - 2.5 - random() * 2.5)
    ctx.stroke()
  }
}

const FLOWER_COLORS = ['#e8dcc0', '#d9b84f', '#c98a9a', '#a69bd0']

function drawFlowers(ctx, x, y, random) {
  const color = FLOWER_COLORS[Math.floor(random() * FLOWER_COLORS.length)]
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = color
    ctx.fillRect(x + (random() - 0.5) * 8, y + (random() - 0.5) * 4, 1.3, 1.3)
  }
}

function drawShrub(ctx, tile, random) {
  const { x, y } = tileToScreen(tile.i + (random() - 0.5) * 0.6, tile.j + (random() - 0.5) * 0.6)
  ctx.fillStyle = 'rgba(10, 20, 5, 0.22)'
  ctx.beginPath()
  ctx.ellipse(x + 2, y + 0.5, 6, 2.4, 0, 0, Math.PI * 2)
  ctx.fill()
  const base = LEAF_TONES[Math.floor(random() * LEAF_TONES.length)]
  for (let k = 0; k < 6; k++) {
    const px = x + (random() - 0.5) * 7
    const py = y - 2 - random() * 3
    const r = 2 + random() * 1.8
    const light = 0.75 + (py < y - 3.5 ? 0.3 : 0) + (px < x ? 0.1 : 0)
    ctx.fillStyle = `rgb(${base[0] * light}, ${base[1] * light}, ${base[2] * light})`
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawRock(ctx, tile, random) {
  const { x, y } = tileToScreen(tile.i + (random() - 0.5) * 0.5, tile.j + (random() - 0.5) * 0.5)
  const s = 3.5 + random() * 4.5
  ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
  ctx.beginPath()
  ctx.ellipse(x + s * 0.5, y + 0.5, s * 1.2, s * 0.45, 0, 0, Math.PI * 2)
  ctx.fill()
  // Cuerpo de la roca: forma irregular, oscura abajo a la derecha.
  const g = ctx.createLinearGradient(x - s, y - s * 1.4, x + s, y)
  g.addColorStop(0, '#bdb4a4')
  g.addColorStop(0.5, '#8d8475')
  g.addColorStop(1, '#4f483e')
  ctx.fillStyle = g
  blob(ctx, x, y - s * 0.45, s, s * 0.7, random)
  ctx.fill()
  // Cara de arriba más clara y algo de musgo.
  ctx.fillStyle = 'rgba(235, 228, 212, 0.35)'
  blob(ctx, x - s * 0.25, y - s * 0.8, s * 0.5, s * 0.28, random)
  ctx.fill()
  if (random() < 0.5) {
    ctx.fillStyle = 'rgba(96, 122, 60, 0.6)'
    blob(ctx, x + s * 0.2, y - s * 0.95, s * 0.35, s * 0.18, random)
    ctx.fill()
  }
}

// Cada casa va en su propio canvas para que PixiJS la ordene con los habitantes
// (así tapa a quien pasa por detrás). El centro de su planta queda en (HUT_ANCHOR_X, HUT_ANCHOR_Y).
export const HUT_CANVAS_W = 48
export const HUT_CANVAS_H = 48
export const HUT_ANCHOR_X = 24
export const HUT_ANCHOR_Y = 38
export const HUT_VARIANTS = 4

const WALLS = [
  [196, 172, 132],
  [178, 150, 112],
  [204, 186, 150],
  [168, 146, 118],
]
const ROOFS = [
  [196, 160, 96],
  [170, 134, 80],
  [150, 118, 74],
  [184, 150, 98],
]

export function drawHutCanvas(variant) {
  const canvas = document.createElement('canvas')
  canvas.width = HUT_CANVAS_W * 2
  canvas.height = HUT_CANVAS_H * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  drawHouse(ctx, HUT_ANCHOR_X, HUT_ANCHOR_Y, variant % HUT_VARIANTS, seededRandom(variant * 131 + 7))
  return canvas
}

const shade = (c, k) => `rgb(${Math.round(Math.min(255, c[0] * k))}, ${Math.round(Math.min(255, c[1] * k))}, ${Math.round(Math.min(255, c[2] * k))})`

function polygon(ctx, points, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  points.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
  ctx.closePath()
  ctx.fill()
}

// Casa de planta cuadrada vista en isométrico: paredes de adobe y madera,
// tejado de paja a dos aguas, puerta y ventana. La luz viene de la izquierda.
function drawHouse(ctx, x, y, variant, random) {
  const hw = TILE_W * 0.42
  const hh = TILE_H * 0.42
  const wallH = 9 + (variant % 2) * 2
  const ridgeH = 11
  const wall = WALLS[variant]
  const roof = ROOFS[variant]
  const top = [x, y - hh]
  const right = [x + hw, y]
  const bottom = [x, y + hh]
  const left = [x - hw, y]
  const up = ([px, py], h) => [px, py - h]
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  const ridgeA = up(mid(left, top), wallH + ridgeH)
  const ridgeB = up(mid(bottom, right), wallH + ridgeH)

  // Sombra en el suelo.
  ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
  ctx.beginPath()
  ctx.ellipse(x + 6, y + 2, hw * 1.25, hh * 1.3, 0, 0, Math.PI * 2)
  ctx.fill()

  // Pared derecha (en sombra) con el hastial triangular.
  polygon(ctx, [bottom, right, up(right, wallH), ridgeB, up(bottom, wallH)], shade(wall, 0.68))
  // Pared izquierda (iluminada).
  polygon(ctx, [left, bottom, up(bottom, wallH), up(left, wallH)], shade(wall, 1.02))

  // Postes de madera en las esquinas y vigas.
  ctx.strokeStyle = 'rgba(70, 48, 30, 0.85)'
  ctx.lineWidth = 1.2
  for (const corner of [left, bottom, right]) {
    ctx.beginPath()
    ctx.moveTo(...corner)
    ctx.lineTo(...up(corner, wallH))
    ctx.stroke()
  }
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(...up(left, wallH * 0.5))
  ctx.lineTo(...up(bottom, wallH * 0.5))
  ctx.stroke()

  // Manchas del adobe.
  for (let k = 0; k < 10; k++) {
    const t = random()
    const h = random() * wallH
    const onLeft = random() < 0.5
    const p = onLeft ? [lerp(left[0], bottom[0], t), lerp(left[1], bottom[1], t) - h] : [lerp(bottom[0], right[0], t), lerp(bottom[1], right[1], t) - h]
    ctx.fillStyle = random() < 0.5 ? 'rgba(255, 240, 210, 0.18)' : 'rgba(60, 40, 20, 0.15)'
    ctx.fillRect(p[0], p[1], 1.5, 1)
  }

  // Puerta en la pared izquierda y ventana en la derecha.
  const doorBase = [lerp(left[0], bottom[0], 0.55), lerp(left[1], bottom[1], 0.55)]
  polygon(ctx, [doorBase, [doorBase[0] + 3.2, doorBase[1] + 1.6], [doorBase[0] + 3.2, doorBase[1] + 1.6 - 6.5], [doorBase[0], doorBase[1] - 6.5]], '#3b2a1c')
  const win = [lerp(bottom[0], right[0], 0.45), lerp(bottom[1], right[1], 0.45) - wallH * 0.45]
  polygon(ctx, [win, [win[0] + 2.6, win[1] - 1.3], [win[0] + 2.6, win[1] - 3.8], [win[0], win[1] - 2.5]], '#2b2018')

  // Tejado de paja con alero: faldón trasero, faldón delantero y borde.
  const eave = 2.2
  const eL = up([left[0] - eave, left[1] + 0.5], wallH - 1)
  const eB = up([bottom[0], bottom[1] + eave], wallH - 1)
  const eR = up([right[0] + eave, right[1] + 0.5], wallH - 1)
  const eT = up([top[0], top[1] - eave], wallH - 1)
  const rA = [ridgeA[0] - eave * 0.8, ridgeA[1] - 0.4]
  const rB = [ridgeB[0] + eave * 0.8, ridgeB[1] + 0.4]
  polygon(ctx, [rA, rB, eR, eT], shade(roof, 0.62))
  const front = ctx.createLinearGradient(eL[0], eL[1], ridgeA[0], ridgeA[1])
  front.addColorStop(0, shade(roof, 0.82))
  front.addColorStop(1, shade(roof, 1.15))
  polygon(ctx, [eL, eB, rB, rA], front)

  // Trazos de paja en el faldón delantero, siguiendo la pendiente.
  for (let k = 0; k < 26; k++) {
    const t = random()
    const s0 = [lerp(eL[0], eB[0], t), lerp(eL[1], eB[1], t)]
    const s1 = [lerp(rA[0], rB[0], t), lerp(rA[1], rB[1], t)]
    const a0 = random() * 0.7
    const len = 0.15 + random() * 0.25
    ctx.strokeStyle = random() < 0.55 ? 'rgba(90, 62, 30, 0.35)' : 'rgba(250, 230, 170, 0.35)'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(lerp(s0[0], s1[0], a0), lerp(s0[1], s1[1], a0))
    ctx.lineTo(lerp(s0[0], s1[0], a0 + len), lerp(s0[1], s1[1], a0 + len))
    ctx.stroke()
  }
  // Borde del alero y cumbrera.
  ctx.strokeStyle = shade(roof, 0.5)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(...eL)
  ctx.lineTo(...eB)
  ctx.lineTo(...eR)
  ctx.stroke()
  ctx.strokeStyle = shade(roof, 1.25)
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(...rA)
  ctx.lineTo(...rB)
  ctx.stroke()
}

// Pozo y altar: cada uno en su canvas (como las casas) para ordenarlos con los habitantes.
export const PROP_CANVAS = 40
export const PROP_ANCHOR_Y = 32

export function drawWellCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = PROP_CANVAS * 2
  canvas.height = PROP_CANVAS * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  const x = PROP_CANVAS / 2
  const y = PROP_ANCHOR_Y
  const r = 7
  ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
  ctx.beginPath()
  ctx.ellipse(x + 3, y + 1, r * 1.4, r * 0.6, 0, 0, Math.PI * 2)
  ctx.fill()
  // Brocal de piedra (cilindro).
  const stone = ctx.createLinearGradient(x - r, 0, x + r, 0)
  stone.addColorStop(0, '#b8ae9c')
  stone.addColorStop(1, '#6a6255')
  ctx.fillStyle = stone
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI)
  ctx.lineTo(x - r, y - 5)
  ctx.ellipse(x, y - 5, r, r * 0.5, 0, Math.PI, 0, true)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(60, 50, 40, 0.5)'
  ctx.lineWidth = 0.6
  for (let k = 1; k < 3; k++) {
    ctx.beginPath()
    ctx.ellipse(x, y - 5 + k * 1.8, r, r * 0.5, 0, 0, Math.PI)
    ctx.stroke()
  }
  // Agua oscura dentro.
  ctx.fillStyle = '#9a917f'
  ctx.beginPath()
  ctx.ellipse(x, y - 5, r, r * 0.5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2c4250'
  ctx.beginPath()
  ctx.ellipse(x, y - 5, r * 0.75, r * 0.36, 0, 0, Math.PI * 2)
  ctx.fill()
  // Postes y tejadillo.
  ctx.strokeStyle = '#5a412c'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(x - r + 1, y - 4)
  ctx.lineTo(x - r + 1, y - 18)
  ctx.moveTo(x + r - 1, y - 4)
  ctx.lineTo(x + r - 1, y - 18)
  ctx.moveTo(x - r + 1, y - 15)
  ctx.lineTo(x + r - 1, y - 15)
  ctx.stroke()
  const roof = ctx.createLinearGradient(x - r, y - 24, x + r, y - 16)
  roof.addColorStop(0, '#e0c88d')
  roof.addColorStop(1, '#8a6a3e')
  ctx.fillStyle = roof
  ctx.beginPath()
  ctx.moveTo(x, y - 25)
  ctx.lineTo(x + r + 3, y - 17)
  ctx.lineTo(x - r - 3, y - 17)
  ctx.closePath()
  ctx.fill()
  // Cubo colgando.
  ctx.strokeStyle = 'rgba(60, 45, 30, 0.8)'
  ctx.lineWidth = 0.5
  ctx.beginPath()
  ctx.moveTo(x, y - 15)
  ctx.lineTo(x, y - 10)
  ctx.stroke()
  ctx.fillStyle = '#6e5034'
  ctx.fillRect(x - 1.5, y - 10, 3, 2.5)
  return canvas
}

export function drawShrineCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = PROP_CANVAS * 2
  canvas.height = PROP_CANVAS * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  const x = PROP_CANVAS / 2
  const y = PROP_ANCHOR_Y
  ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
  ctx.beginPath()
  ctx.ellipse(x + 3, y + 1, 11, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  // Base de piedras planas.
  const base = ctx.createLinearGradient(x - 9, 0, x + 9, 0)
  base.addColorStop(0, '#bdb4a2')
  base.addColorStop(1, '#6d6558')
  ctx.fillStyle = base
  ctx.beginPath()
  ctx.ellipse(x, y, 9, 3.5, 0, 0, Math.PI)
  ctx.lineTo(x - 9, y - 3)
  ctx.ellipse(x, y - 3, 9, 3.5, 0, Math.PI, 0, true)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#c9c0ad'
  ctx.beginPath()
  ctx.ellipse(x, y - 3, 9, 3.5, 0, 0, Math.PI * 2)
  ctx.fill()
  // Piedra alta con un símbolo grabado y una luz suave (el vínculo con el dios).
  const stone = ctx.createLinearGradient(x - 4, 0, x + 4, 0)
  stone.addColorStop(0, '#d0c8b6')
  stone.addColorStop(1, '#7a7264')
  ctx.fillStyle = stone
  ctx.beginPath()
  ctx.moveTo(x - 4, y - 3)
  ctx.lineTo(x - 3.5, y - 18)
  ctx.quadraticCurveTo(x, y - 23, x + 3.5, y - 18)
  ctx.lineTo(x + 4, y - 3)
  ctx.closePath()
  ctx.fill()
  const glow = ctx.createRadialGradient(x, y - 13, 0, x, y - 13, 9)
  glow.addColorStop(0, 'rgba(255, 225, 150, 0.55)')
  glow.addColorStop(1, 'rgba(255, 225, 150, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y - 13, 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(120, 85, 40, 0.9)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.arc(x, y - 13, 2, 0, Math.PI * 2)
  ctx.moveTo(x, y - 17)
  ctx.lineTo(x, y - 9)
  ctx.stroke()
  // Ofrendas: dos velas y unas flores.
  ctx.fillStyle = '#efe6d2'
  ctx.fillRect(x - 7, y - 6, 1.4, 3)
  ctx.fillRect(x + 6, y - 6, 1.4, 3)
  ctx.fillStyle = '#ffc46b'
  ctx.fillRect(x - 6.8, y - 7.2, 1, 1.2)
  ctx.fillRect(x + 6.2, y - 7.2, 1, 1.2)
  ctx.fillStyle = '#c98a9a'
  ctx.fillRect(x - 2, y - 2.5, 1.3, 1.3)
  ctx.fillStyle = '#d9b84f'
  ctx.fillRect(x + 1, y - 2, 1.3, 1.3)
  return canvas
}

// Templo de piedra con columnas y tejado a dos aguas, en perspectiva como las casas.
export const TEMPLE_CANVAS = 64
export const TEMPLE_ANCHOR_Y = 46

export function drawTempleCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = TEMPLE_CANVAS * 2
  canvas.height = TEMPLE_CANVAS * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  const ox = TEMPLE_CANVAS / 2
  const oy = TEMPLE_ANCHOR_Y
  const k = 11
  // (u, v, altura) a pantalla: u va abajo a la derecha y v abajo a la izquierda.
  const P = (u, v, h) => [ox + (u - v) * k, oy + ((u + v) * k) / 2 - h]
  const poly = (points, fill) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    points.forEach(([u, v, h], n) => (n ? ctx.lineTo(...P(u, v, h)) : ctx.moveTo(...P(u, v, h))))
    ctx.closePath()
    ctx.fill()
  }
  // Sombra.
  ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
  ctx.beginPath()
  ctx.ellipse(ox + 4, oy + 2, 28, 13, 0, 0, Math.PI * 2)
  ctx.fill()
  // Escalinata y plataforma.
  const base = 4
  poly([[1.15, -1.15, 0], [1.15, 1.15, 0], [1.15, 1.15, base], [1.15, -1.15, base]], '#8a8170')
  poly([[-1.15, 1.15, 0], [1.15, 1.15, 0], [1.15, 1.15, base], [-1.15, 1.15, base]], '#a59b88')
  poly([[-1.15, -1.15, base], [1.15, -1.15, base], [1.15, 1.15, base], [-1.15, 1.15, base]], '#cfc6b2')
  // Muro del fondo (la sala) en sombra.
  const top = base + 15
  poly([[-0.8, -0.8, base], [0.8, -0.8, base], [0.8, -0.8, top], [-0.8, -0.8, top]], '#9b917e')
  poly([[-0.8, -0.8, base], [-0.8, 0.8, base], [-0.8, 0.8, top], [-0.8, -0.8, top]], '#b4aa96')
  // Luz cálida dentro.
  const [gx, gy] = P(-0.4, -0.4, base + 6)
  const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, 10)
  glow.addColorStop(0, 'rgba(255, 215, 140, 0.7)')
  glow.addColorStop(1, 'rgba(255, 215, 140, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(gx, gy, 10, 0, Math.PI * 2)
  ctx.fill()
  // Columnas: primero las de atrás.
  const columns = [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0, 0.85], [0.85, 0], [0.85, 0.85]]
  columns.sort((a, b) => a[0] + a[1] - (b[0] + b[1]))
  for (const [u, v] of columns) {
    const [x, y] = P(u, v, base)
    const shade = ctx.createLinearGradient(x - 2.2, 0, x + 2.2, 0)
    shade.addColorStop(0, '#ece4d2')
    shade.addColorStop(1, '#9c927f')
    ctx.fillStyle = shade
    ctx.fillRect(x - 2.2, y - 15, 4.4, 15)
    ctx.fillStyle = '#ddd4c0'
    ctx.fillRect(x - 2.8, y - 16, 5.6, 1.6)
  }
  // Tejado a dos aguas con la cumbrera a lo largo de u.
  const eave = top
  const ridge = top + 8
  poly([[-1.05, -1.05, eave], [1.05, -1.05, eave], [1.05, 0, ridge], [-1.05, 0, ridge]], '#8d5a43')
  poly([[-1.05, 1.05, eave], [1.05, 1.05, eave], [1.05, 0, ridge], [-1.05, 0, ridge]], '#b4745a')
  poly([[1.05, -1.05, eave], [1.05, 1.05, eave], [1.05, 0, ridge]], '#d8cdb8')
  // Remate dorado en la punta.
  const [rx, ry] = P(1.05, 0, ridge)
  ctx.fillStyle = '#e8c36a'
  ctx.beginPath()
  ctx.arc(rx, ry - 1.5, 1.6, 0, Math.PI * 2)
  ctx.fill()
  return canvas
}

function drawCampfire(ctx, center) {
  const { x, y } = tileToScreen(center.i, center.j)
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 40)
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.45)')
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.ellipse(x, y, 40, 22, 0, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    ctx.fillStyle = i % 2 ? '#7d776e' : '#9a9387'
    ctx.beginPath()
    ctx.ellipse(x + Math.cos(a) * 7, y + Math.sin(a) * 3.5, 2.5, 1.8, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#ffb347'
  ctx.beginPath()
  ctx.moveTo(x - 3, y)
  ctx.quadraticCurveTo(x, y - 12, x + 3, y)
  ctx.closePath()
  ctx.fill()
}
