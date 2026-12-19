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

const lerp = (a, b, t) => a + (b - a) * t
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const rgb = (c, k = 1) => `rgb(${Math.round(c[0] * k)}, ${Math.round(c[1] * k)}, ${Math.round(c[2] * k)})`
const clamp01 = (v) => Math.max(0, Math.min(1, v))

// Centro de una casilla en el canvas.
export function tileToScreen(i, j) {
  return { x: (i - j) * (TILE_W / 2) + CANVAS_W / 2, y: (i + j) * (TILE_H / 2) + TOP + TILE_H / 2 }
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
  for (let r = 2; r < 16; r++) {
    for (let di = -r; di <= r; di++) {
      for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) === r) ring.push([c + di, c + dj, r])
      }
    }
  }
  // Chozas: una casilla libre con otra libre delante (para la puerta), dejando calles.
  for (const [i, j] of ring) {
    if (huts.length >= hutCount) break
    if ((i + j) % 2 !== 0 || (i % 3 === 0 && j % 3 === 0)) continue
    if (free(i, j) && free(i + 1, j + 1)) {
      huts.push({ i, j })
      used.add(key(i, j))
    }
  }
  // Campos de 2x2 en tierra fértil, más lejos que las chozas.
  const farthestHut = huts.reduce((m, h) => Math.max(m, Math.abs(h.i - c), Math.abs(h.j - c)), 2)
  for (const [i, j, r] of ring) {
    if (fields.length >= fieldCount) break
    if (r < farthestHut + 2 || r > farthestHut + 7 || i % 3 !== 0 || j % 3 !== 0) continue
    const cells = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]
    if (cells.every(([a, b]) => free(a, b) && tileAt(tiles, a, b).type !== 'sand')) {
      fields.push({ i, j })
      cells.forEach(([a, b]) => used.add(key(a, b)))
    }
  }
  return { huts, fields, used, center: { i: c, j: c } }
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

export function drawSettlementScene(canvas, tiles, layout, settlement, planet) {
  canvas.width = CANVAS_W
  canvas.height = CANVAS_H
  const ctx = canvas.getContext('2d')
  const random = seededRandom(settlement.id * 7919 + (planet.seed ?? 1))
  ctx.fillStyle = '#16141b'
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

  const isPlaza = (t) => Math.abs(t.i - layout.center.i) <= 1 && Math.abs(t.j - layout.center.j) <= 1
  const fieldCells = new Set()
  for (const f of layout.fields) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) fieldCells.add((f.i + a) * 1000 + f.j + b)
  const hutDoors = new Set(layout.huts.map((h) => (h.i + 1) * 1000 + h.j + 1))

  // 1) Suelo: casillas con un poco de variación de color, ligeramente más grandes para que no se vean juntas.
  for (const t of tiles) {
    const { x, y } = tileToScreen(t.i, t.j)
    let color = groundColor(t)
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
    if (isPlaza(t) || hutDoors.has(t.i * 1000 + t.j)) color = mix(color, COLORS.dirt, 0.75)
    if (fieldCells.has(t.i * 1000 + t.j)) color = COLORS.field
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

  // 3) Surcos de los campos.
  ctx.strokeStyle = 'rgba(70, 50, 28, 0.55)'
  ctx.lineWidth = 1
  for (const f of layout.fields) {
    for (let s = 0; s < 6; s++) {
      const a = tileToScreen(f.i + s / 3 - 0.45, f.j - 0.45)
      const b = tileToScreen(f.i + s / 3 - 0.45, f.j + 1.45)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    // Brotes verdes.
    for (let s = 0; s < 14; s++) {
      const p = tileToScreen(f.i - 0.4 + random() * 1.8, f.j - 0.4 + random() * 1.8)
      ctx.fillStyle = 'rgba(120, 160, 70, 0.9)'
      ctx.fillRect(p.x - 1, p.y - 2, 2, 2)
    }
  }

  // 4) Objetos con altura, de atrás hacia delante: árboles, rocas, chozas y la hoguera.
  const objects = []
  for (const t of tiles) {
    const cleared = layout.used.has(t.i * 1000 + t.j) || hutDoors.has(t.i * 1000 + t.j)
    if (t.type === 'forest' && !cleared) objects.push({ depth: t.i + t.j, draw: () => drawTree(ctx, t, random, 2) })
    else if (t.type === 'grass' && !cleared && random() < 0.03 + t.fertility * 0.04) objects.push({ depth: t.i + t.j, draw: () => drawTree(ctx, t, random, 1) })
    else if (t.type === 'rock' && random() < 0.25) objects.push({ depth: t.i + t.j, draw: () => drawRock(ctx, t, random) })
  }
  for (const h of layout.huts) objects.push({ depth: h.i + h.j + 0.5, draw: () => drawHut(ctx, h) })
  objects.push({ depth: layout.center.i + layout.center.j, draw: () => drawCampfire(ctx, layout.center) })
  objects.sort((a, b) => a.depth - b.depth).forEach((o) => o.draw())

  return canvas
}

function drawTree(ctx, tile, random, count) {
  const cold = tile.temp < 0.3
  for (let n = 0; n < count; n++) {
    const { x, y } = tileToScreen(tile.i + (random() - 0.5) * 0.6, tile.j + (random() - 0.5) * 0.6)
    const size = 7 + random() * 5
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)'
    ctx.beginPath()
    ctx.ellipse(x + 3, y, size * 0.9, size * 0.35, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#5a412c'
    ctx.fillRect(x - 1.2, y - size * 0.9, 2.4, size * 0.9)
    if (cold) {
      // Abeto.
      const g = ctx.createLinearGradient(x - size, 0, x + size, 0)
      g.addColorStop(0, '#5f8a5c')
      g.addColorStop(1, '#2c4a32')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x, y - size * 2.6)
      ctx.lineTo(x + size * 0.8, y - size * 0.5)
      ctx.lineTo(x - size * 0.8, y - size * 0.5)
      ctx.closePath()
      ctx.fill()
    } else {
      const cy = y - size * 1.4
      const g = ctx.createRadialGradient(x - size * 0.35, cy - size * 0.4, size * 0.1, x, cy, size)
      g.addColorStop(0, '#9cbf6a')
      g.addColorStop(0.45, '#5c8a44')
      g.addColorStop(1, '#2f4f2a')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, cy, size, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function drawRock(ctx, tile, random) {
  const { x, y } = tileToScreen(tile.i, tile.j)
  const s = 5 + random() * 5
  const g = ctx.createLinearGradient(x - s, y - s, x + s, y)
  g.addColorStop(0, '#b3a999')
  g.addColorStop(1, '#5e564b')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(x, y - s * 0.4, s, s * 0.7, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawHut(ctx, hut) {
  const { x, y } = tileToScreen(hut.i, hut.j)
  const r = TILE_W * 0.36
  // Sombra.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.beginPath()
  ctx.ellipse(x + 4, y + 1, r * 1.15, r * 0.5, 0, 0, Math.PI * 2)
  ctx.fill()
  // Pared de barro (cilindro corto).
  const wall = ctx.createLinearGradient(x - r, 0, x + r, 0)
  wall.addColorStop(0, '#d8c09a')
  wall.addColorStop(1, '#8c6f4f')
  ctx.fillStyle = wall
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI)
  ctx.lineTo(x - r, y - r * 0.55)
  ctx.ellipse(x, y - r * 0.55, r, r * 0.5, 0, Math.PI, 0, true)
  ctx.closePath()
  ctx.fill()
  // Puerta mirando hacia delante.
  ctx.fillStyle = '#3a281b'
  ctx.beginPath()
  ctx.ellipse(x + r * 0.35, y + r * 0.05, r * 0.18, r * 0.32, 0, Math.PI, 0)
  ctx.fill()
  // Tejado de paja cónico.
  const roof = ctx.createLinearGradient(x - r * 1.2, y - r * 2, x + r * 1.2, y)
  roof.addColorStop(0, '#ecd497')
  roof.addColorStop(0.5, '#b8904f')
  roof.addColorStop(1, '#6f5030')
  ctx.fillStyle = roof
  ctx.beginPath()
  ctx.moveTo(x, y - r * 2.1)
  ctx.lineTo(x + r * 1.2, y - r * 0.5)
  ctx.ellipse(x, y - r * 0.5, r * 1.2, r * 0.55, 0, 0, Math.PI)
  ctx.closePath()
  ctx.fill()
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
