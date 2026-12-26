// Qué hay en un asentamiento y dónde: el terreno en casillas (agua, roca, hierba, bosque...)
// y la distribución de casas, caminos, campos y edificios. Aquí no se dibuja nada:
// eso lo hace settlementRenderer.js con lo que hay en la carpeta village/.
import { computeSeaLevel, terrainAt, valueNoise3 } from '../sim/geography.js'

export const MAP_SIZE = 56 // casillas por lado
// Casillas de más por cada lado: solo se ven a lo lejos, nadie llega a ellas.
export const BORDER = 12
const SPAN = 0.14 // trozo del planeta que se ve (en radios del planeta)
// Claro alrededor de la plaza (en casillas): ahí no hay árboles y ahí se construye.
// Es fijo, así el terreno se pinta una sola vez aunque el asentamiento crezca.
export const CLEAR_RADIUS = 12

// ---------- Terreno ----------

// Devuelve una función que dice qué hay en una casilla: agua, hielo, nieve, roca, arena, hierba o bosque.
// Vale también para casillas de fuera del mapa (las del fondo).
export function terrainReader(settlement, planet) {
  const seed = planet.seed ?? 1
  const seaLevel = computeSeaLevel(planet)
  return (i, j) => {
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
    return { i, j, type, fertility: t.fertility, temp: t.temp, shade: detail, patch: local }
  }
}

// Las casillas del mapa, por filas.
export function buildTerrain(readTile) {
  const tiles = []
  for (let j = 0; j < MAP_SIZE; j++) for (let i = 0; i < MAP_SIZE; i++) tiles.push(readTile(i, j))
  // La plaza siempre en tierra: si el centro cae en agua, se convierte en tierra.
  const center = tiles[(MAP_SIZE / 2) * MAP_SIZE + MAP_SIZE / 2]
  if (center.type === 'water' || center.type === 'ice') center.type = 'grass'
  return tiles
}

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

  // Caminos: desde cada puerta (y desde el pozo, el altar y el templo) hasta la plaza o hasta
  // un camino que ya exista, lo que quede más cerca. Así se juntan en calles en vez de ir en paralelo.
  // Cada casilla del camino guarda con cuál se une (to).
  const paths = []
  const pathSet = new Set()
  const inPlaza = (i, j) => Math.max(Math.abs(i - c), Math.abs(j - c)) <= 1
  const passable = (i, j) => reachable.has(key(i, j)) && (inPlaza(i, j) || !used.has(key(i, j)))
  for (const building of [well, shrine, temple, ...huts]) {
    if (!building) continue
    const start = [building.door.i, building.door.j]
    const previous = new Map([[key(...start), null]])
    const pending = [start]
    let end = null
    while (pending.length && !end) {
      const [i, j] = pending.shift()
      if (inPlaza(i, j) || pathSet.has(key(i, j))) end = [i, j]
      else {
        for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const k = key(i + a, j + b)
          if (previous.has(k) || Math.max(Math.abs(i + a - c), Math.abs(j + b - c)) > CLEAR_RADIUS || !passable(i + a, j + b)) continue
          previous.set(k, [i, j])
          pending.push([i + a, j + b])
        }
      }
    }
    for (let cell = end; cell; cell = previous.get(key(...cell))) {
      const before = previous.get(key(...cell))
      if (!before) break
      pathSet.add(key(...before))
      paths.push({ i: before[0], j: before[1], to: { i: cell[0], j: cell[1] } })
    }
  }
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
