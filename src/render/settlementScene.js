// Vista de un asentamiento desde arriba en diagonal (isométrica): el terreno de alrededor
// en casillas, los árboles, las chozas, los campos y la plaza con la hoguera.
// Se pinta en un canvas grande una sola vez (y otra vez si cambia el número de chozas);
// los habitantes se mueven encima con PixiJS.
import { drawPixelCampfire } from './pixelArt.js'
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

// Coloca casas alrededor de la plaza (una por cada 5 habitantes), separadas entre sí,
// caminos de tierra desde cada puerta hasta la plaza, y campos más afuera.
// Siempre en el mismo orden, así al crecer solo se añaden cosas nuevas.
export function buildLayout(tiles, settlement) {
  const c = MAP_SIZE / 2
  const huts = []
  const fields = []
  const hutCount = Math.min(30, Math.max(2, Math.ceil(settlement.population / 5)))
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
  // Pozo, altar y templo junto a la plaza; casas más afuera. Cada edificio ocupa en el suelo
  // lo mismo que su dibujo (casa 2x2 casillas, templo 3x3, pozo y altar 1) y alrededor deja
  // al menos una casilla libre, así nada se pisa y siempre se puede pasar entre ellos.
  // (i, j) es la casilla de delante a la derecha del edificio; la puerta mira hacia abajo a la izquierda
  // y la casilla de delante de la puerta (door) se queda libre para llegar andando.
  const solid = new Set() // casillas ocupadas por edificios
  const structure = (i, j, size) => {
    const back = Math.floor((size - 1) / 2)
    return { i, j, size, door: { i: i - back, j: j + 1 }, center: { i: i - (size - 1) / 2, j: j - (size - 1) / 2 } }
  }
  const footprint = (i, j, size) => {
    const cells = []
    for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) cells.push([i - a, j - b])
    return cells
  }
  const fits = (s, margin, minRing) => {
    const cells = footprint(s.i, s.j, s.size)
    if (!cells.every(([a, b]) => free(a, b) && Math.max(Math.abs(a - c), Math.abs(b - c)) >= minRing)) return false
    if (!free(s.door.i, s.door.j)) return false
    for (let a = s.i - s.size + 1 - margin; a <= s.i + margin; a++) {
      for (let b = s.j - s.size + 1 - margin; b <= s.j + margin; b++) if (solid.has(key(a, b))) return false
    }
    return true
  }
  const build = (s) => {
    footprint(s.i, s.j, s.size).forEach(([a, b]) => {
      used.add(key(a, b))
      solid.add(key(a, b))
    })
    used.add(key(s.door.i, s.door.j))
    return s
  }
  const spotNear = (preferred, size, margin = 1) => {
    for (const [i, j] of [preferred, ...ring]) {
      const s = structure(i, j, size)
      if (fits(s, margin, 2)) return build(s)
    }
    return null
  }
  const well = spotNear([c - 2, c - 1], 1)
  // El altar solo aparece cuando la especie ya conoce al jugador (paso 4: relación con el dios).
  const shrine = settlement.knowsGod ? spotNear([c + 1, c - 3], 1) : null
  // El templo, cuando te lo construyen (también mientras lo levantan), con más espacio alrededor.
  const temple = settlement.knowsGod && (settlement.temple || settlement.effects?.build) ? spotNear([c + 4, c], 3, 2) : null

  // Casas: 2x2 casillas, nunca pegadas a la plaza (queda un anillo para andar alrededor).
  // Entre dos casas se dejan dos casillas si cabe (si no, una), y el orden lleva un poco de azar fijo
  // (según la casilla) para que no salgan en filas perfectas.
  const jitter = (i, j) => ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1 + 1) % 1
  const candidates = ring.filter(([, , r]) => r >= 4).sort((a, b) => a[2] + jitter(a[0], a[1]) * 2.5 - (b[2] + jitter(b[0], b[1]) * 2.5))
  // Si en un sitio estrecho no cabe ninguna casa, se vuelve a probar con menos hueco,
  // para que nunca quede una aldea sin casas.
  for (const margin of [2, 1, 0]) {
    for (const [i, j] of candidates) {
      if (huts.length >= hutCount) break
      const s = structure(i, j, 2)
      if (fits(s, margin, 3)) huts.push({ ...build(s), look: Math.floor(jitter(j, i) * 1000) })
    }
    if (huts.length >= hutCount || (huts.length && margin === 1)) break
  }

  // Caminos: desde la plaza hasta cada puerta (y hasta el pozo, el altar y el templo)
  // por el camino más corto. Como todos salen de la plaza, se juntan en calles.
  const parent = new Map([[key(c, c), null]])
  const queue2 = [[c, c]]
  const passable = (i, j) => reachable.has(key(i, j)) && (!used.has(key(i, j)) || Math.max(Math.abs(i - c), Math.abs(j - c)) <= 1)
  while (queue2.length) {
    const [i, j] = queue2.shift()
    for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const k = key(i + a, j + b)
      if (parent.has(k) || Math.max(Math.abs(i + a - c), Math.abs(j + b - c)) > CLEAR_RADIUS) continue
      const isGoal = [...huts, well, shrine, temple].some((h) => h && h.door.i === i + a && h.door.j === j + b)
      if (!passable(i + a, j + b) && !isGoal) continue
      parent.set(k, [i, j])
      if (!isGoal) queue2.push([i + a, j + b])
    }
  }
  const pathSet = new Set()
  for (const h of [...huts, well, shrine, temple]) {
    if (!h) continue
    let step = parent.get(key(h.door.i, h.door.j)) ? [h.door.i, h.door.j] : null
    while (step && Math.max(Math.abs(step[0] - c), Math.abs(step[1] - c)) > 1) {
      pathSet.add(key(step[0], step[1]))
      step = parent.get(key(step[0], step[1]))
    }
  }
  const paths = [...pathSet].map((k) => ({ i: Math.floor(k / 1000), j: k % 1000 }))
  pathSet.forEach((k) => used.add(k))

  // Campos de 2x2 en tierra fértil, más lejos que las chozas.
  const farthestHut = huts.reduce((m, h) => Math.max(m, Math.abs(h.i - c), Math.abs(h.j - c)), 2)
  for (const [i, j, r] of ring) {
    if (fields.length >= fieldCount) break
    if (r < farthestHut + 2 || r > CLEAR_RADIUS - 1 || i % 3 !== 0 || j % 3 !== 0) continue
    const cells = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]
    const nearBuilding = cells.some(([a, b]) => [-1, 0, 1].some((da) => [-1, 0, 1].some((db) => solid.has(key(a + da, b + db)))))
    if (!nearBuilding && cells.every(([a, b]) => free(a, b) && tileAt(tiles, a, b).type !== 'sand')) {
      fields.push({ i, j })
      cells.forEach(([a, b]) => used.add(key(a, b)))
    }
  }
  return { huts, fields, paths, well, shrine, temple, used, solid, center: { i: c, j: c } }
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
  // Caminos de tierra pisada: una banda que une el centro de cada casilla del camino con sus vecinas
  // (y con la plaza y las puertas), con los bordes suaves. Encima, alguna piedrecita.
  const key = (i, j) => i * 1000 + j
  const onPath = new Set(layout.paths.map((p) => key(p.i, p.j)))
  const ends = new Set([...layout.huts, layout.well, layout.shrine, layout.temple].filter(Boolean).map((s) => key(s.door.i, s.door.j)))
  const c = layout.center
  const isRoad = (i, j) => onPath.has(key(i, j)) || ends.has(key(i, j)) || (Math.abs(i - c.i) <= 1 && Math.abs(j - c.j) <= 1)
  ctx.lineCap = 'round'
  for (const [width, color] of [[13, 'rgba(140, 110, 76, 0.35)'], [9, 'rgba(146, 116, 80, 0.8)'], [4, 'rgba(172, 142, 102, 0.45)']]) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const p of layout.paths) {
      const a = tileToScreen(p.i, p.j)
      for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        if (!isRoad(p.i + di, p.j + dj)) continue
        const b = tileToScreen(p.i + di, p.j + dj)
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
      }
    }
    ctx.stroke()
  }
  for (const p of layout.paths) {
    const random = seededRandom(p.i * 31 + p.j * 17 + 3)
    if (random() < 0.4) {
      const { x, y } = tileToScreen(p.i, p.j)
      ctx.fillStyle = 'rgba(120, 112, 100, 0.8)'
      ctx.fillRect(Math.round(x + (random() - 0.5) * 10), Math.round(y + (random() - 0.5) * 4), 2, 2)
    }
  }
  // Tierra delante de cada puerta.
  for (const h of layout.huts) {
    const { x, y } = tileToScreen(h.door.i, h.door.j)
    ctx.fillStyle = 'rgba(150, 118, 82, 0.75)'
    diamond(ctx, x, y, TILE_W * 0.85, TILE_H * 0.85)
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

// Hoguera: el resplandor va pintado (como la luz del suelo) y la hoguera, en pixel art.
const campfireArt = typeof document !== 'undefined' ? drawPixelCampfire() : null
function drawCampfire(ctx, center) {
  const { x, y } = tileToScreen(center.i, center.j)
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 40)
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.45)')
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.ellipse(x, y, 40, 22, 0, 0, Math.PI * 2)
  ctx.fill()
  // El dibujo mide 24 x 22 píxeles, uno por píxel del mapa.
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(campfireArt, Math.round(x - 9), Math.round(y - 17), 24, 22)
  ctx.restore()
}
