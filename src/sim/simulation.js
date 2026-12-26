// Reglas de la simulación. Son funciones puras sobre el estado (sin pantalla ni mensajes),
// así se pueden probar sueltas. El Worker solo las llama a su ritmo.
import { computeSeaLevel, getLandPoints, terrainAt } from './geography.js'
import { emptyGod, godDay, inheritFaith, isBlocking, modifiersOf } from './god.js'
import { shamanDay } from './shaman.js'

export const TICKS_PER_SECOND = 5
export const TICKS_PER_DAY = 100 // 20 segundos por día: el segundo asentamiento tarda unos 40 minutos
const START_POPULATION = 10
const EVENT_LOG_SIZE = 30
export const HUNT_RANGE = 0.3 // distancia (en radios del planeta) a la que se puede cazar
export const DANGER_RANGE = 0.25 // distancia a la que molesta un depredador
const SETTLE_MIN_DISTANCE = 0.18
const SETTLE_MAX_DISTANCE = 0.34
// Crías por habitante y día. Un campamento crece deprisa; una aldea ya hecha, más despacio.
const CAMP_BIRTH_RATE = 0.035
const BIRTH_RATE = 0.022
const SPLIT_REST_DAYS = 120 // días que pasan entre un grupo que se marcha y el siguiente (unos 40 minutos)

// Etapas de un asentamiento según su población.
export const STAGES = [
  { id: 'camp', name: 'Campamento', article: 'un', minPopulation: 0 },
  { id: 'village', name: 'Aldea', article: 'una', minPopulation: 25 },
  { id: 'town', name: 'Pueblo', article: 'un', minPopulation: 60 },
]

export function stageOf(population) {
  return [...STAGES].reverse().find((s) => population >= s.minPopulation)
}

// ---------- Azar con semilla (la misma partida da siempre lo mismo) ----------

export function random(state) {
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0
  return state.rng / 4294967296
}

// Redondea al azar: 2,3 da 2 el 70% de las veces y 3 el 30%.
export function randomRound(state, value) {
  const base = Math.floor(value)
  return base + (random(state) < value - base ? 1 : 0)
}

const SYLLABLES = ['ka', 'lu', 'mi', 'to', 'ra', 'ne', 'so', 'vi', 'ar', 'el', 'ma', 'ni', 'ko', 'ta', 'ri', 'yo']

function settlementName(state) {
  // Sin repetir nombre con otro asentamiento vivo.
  for (let tries = 0; ; tries++) {
    const count = 2 + Math.floor(random(state) * 2) + (tries > 20 ? 1 : 0)
    let name = ''
    for (let i = 0; i < count; i++) name += SYLLABLES[Math.floor(random(state) * SYLLABLES.length)]
    name = name[0].toUpperCase() + name.slice(1)
    if (!state.settlements.some((s) => s.name === name)) return name
  }
}

export function addEvent(state, text) {
  state.events.unshift({ day: state.day, text })
  state.events.length = Math.min(state.events.length, EVENT_LOG_SIZE)
}

// ---------- Estado inicial ----------

export function createInitialState(world) {
  const { planet, species, animals } = world
  const points = getLandPoints(planet, animals.length + 1)
  const state = {
    version: 3,
    planet,
    species,
    animals,
    tick: 0,
    day: 1,
    rng: (planet.seed ?? 1) >>> 0 || 1,
    nextId: 1,
    settlements: [],
    zones: animals.map((animal, index) => ({
      animalId: animal.id,
      x: points[index + 1].x,
      y: points[index + 1].y,
      population: animal.startPopulation ?? 40,
    })),
    events: [],
    population: START_POPULATION,
    god: emptyGod(),
  }
  foundSettlement(state, points[0].x, points[0].y, START_POPULATION)
  addEvent(state, `${species.name || 'Tu especie'} llega a su nuevo hogar.`)
  return state
}

// Las partidas guardadas antes se completan con lo que les falte.
export function upgradeState(saved) {
  if (saved.version === 3) return saved
  if (saved.version !== 2) {
    // Antes del paso 3 no había asentamientos.
    const state = createInitialState(saved)
    state.tick = saved.tick ?? 0
    return state
  }
  // Paso 4: relación con el dios.
  saved.god = emptyGod()
  saved.settlements = saved.settlements.map((s) => ({ ...inheritFaith(null), ...s }))
  saved.version = 3
  return saved
}

// Un asentamiento nuevo, o del que acaba de irse un grupo, necesita tiempo antes de que se marche otro.
export function canSplit(state, s) {
  return state.day - Math.max(s.foundedDay, s.lastSplitDay ?? 0) >= SPLIT_REST_DAYS
}

export function foundSettlement(state, x, y, population, parent = null) {
  const terrain = terrainOf(state, x, y)
  const settlement = {
    ...inheritFaith(parent),
    id: state.nextId++,
    name: settlementName(state),
    x,
    y,
    fertility: terrain.fertility,
    population,
    food: population * 3,
    foundedDay: state.day,
    stage: stageOf(population).id,
  }
  state.settlements.push(settlement)
  if (parent) parent.lastSplitDay = state.day
  return settlement
}

// ---------- Un tick ----------

export function step(state) {
  // Si tu pueblo te está hablando, el tiempo espera a que contestes.
  if (isBlocking(state)) return state
  state.tick += 1
  if (state.tick % TICKS_PER_DAY === 0) {
    state.day += 1
    simulateDay(state)
  }
  return state
}

// Un día entero mientras el jugador no está conectado.
export function stepAway(state) {
  state.tick += TICKS_PER_DAY
  state.day += 1
  simulateDay(state, true)
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function zonesWithRole(state, role) {
  return state.zones.filter((zone) => state.animals.find((a) => a.id === zone.animalId)?.role === role)
}

function simulateDay(state, away = false) {
  const { intelligence, sociability, strength } = state.species.traits
  const prey = zonesWithRole(state, 'Presa')
  const predators = zonesWithRole(state, 'Depredador')

  for (const s of [...state.settlements]) {
    const mods = modifiersOf(s)
    // Recolectar: depende de lo fértil que sea el sitio y de la inteligencia.
    // La tierra de alrededor no da para infinitos: hay un máximo por asentamiento.
    const landLimit = (25 + s.fertility * 70) * (0.85 + intelligence * 0.07)
    let food = Math.min(landLimit, s.population * (0.9 + s.fertility * 0.9) * (0.85 + intelligence * 0.07)) * mods.gather

    // Cazar en la zona de presas más cercana, si está a tiro. La fuerza ayuda.
    const target = prey.filter((z) => distance(z, s) < HUNT_RANGE && z.population > 10).sort((a, b) => distance(a, s) - distance(b, s))[0]
    if (target && mods.hunt) {
      const hunters = s.population * 0.25
      const caught = Math.min(target.population * 0.02, randomRound(state, hunters * 0.04 * (0.6 + strength * 0.2)))
      target.population -= caught
      food += caught * 6
    }

    // Comer: una ración por cabeza y día. Lo que sobra se guarda (con un límite).
    s.food += food - s.population
    s.food = Math.min(s.food, s.population * 12 * mods.storeCap)

    if (s.food < 0) {
      // Hambre: muere parte de los que no han comido.
      const deaths = Math.min(s.population, randomRound(state, -s.food * 0.3))
      s.population -= deaths
      s.food = 0
      if (deaths > 0) addEvent(state, `Hambre en ${s.name}: mueren ${deaths}.`)
    } else if (s.food > s.population * 2) {
      // Si hay comida de sobra, nacen crías. La sociabilidad ayuda a criar.
      const birthRate = s.population < STAGES[1].minPopulation ? CAMP_BIRTH_RATE : BIRTH_RATE
      const births = randomRound(state, s.population * birthRate * (0.7 + sociability * 0.1) * mods.births)
      s.population += births
      if (births > 0 && s.population === births + 1) addEvent(state, `Nacen las primeras crías en ${s.name}.`)
    }

    // Vejez y accidentes.
    s.population -= randomRound(state, s.population * 0.008)

    // Depredadores cerca: a veces atacan. La fuerza los mantiene a raya.
    const danger = predators.find((z) => distance(z, s) < DANGER_RANGE && z.population > 0)
    if (danger && !mods.safe && random(state) < 0.05 * (1.4 - strength * 0.2)) {
      const lost = Math.min(s.population, 1 + Math.floor(random(state) * 2))
      s.population -= lost
      const animal = state.animals.find((a) => a.id === danger.animalId)
      addEvent(state, `Un ${animal.name.toLowerCase()} ataca ${s.name}.`)
    }

    // Cambio de etapa. Para bajar de etapa hace falta perder bastante (no por un par de muertes).
    const stage = stageOf(s.population)
    const current = STAGES.findIndex((x) => x.id === s.stage)
    const grew = STAGES.indexOf(stage) > current
    const shrank = s.population < STAGES[current].minPopulation * 0.75
    if (grew || shrank) {
      s.stage = stage.id
      addEvent(state, `${s.name} ${grew ? 'ya es' : 'vuelve a ser'} ${stage.article} ${stage.name.toLowerCase()}.`)
    }

    // Si se quedan demasiados para lo que da la tierra, un grupo se marcha a fundar otro.
    const capacity = landLimit * 0.9
    if (s.population > capacity && s.stage !== 'camp' && mods.split && canSplit(state, s) && random(state) < 0.25) {
      const spot = findNewSpot(state, s)
      if (spot) {
        const leaving = Math.round(s.population * 0.3)
        s.population -= leaving
        s.food -= Math.min(s.food, leaving * 3)
        const child = foundSettlement(state, spot.x, spot.y, leaving, s)
        addEvent(state, `Un grupo de ${leaving} deja ${s.name} y funda ${child.name}.`)
      }
    }

    if (s.population <= 0) {
      state.settlements.splice(state.settlements.indexOf(s), 1)
      addEvent(state, `${s.name} ha quedado abandonado.`)
    }
  }

  // Los animales se recuperan solos hasta un máximo; los depredadores dependen de las presas.
  const totalPrey = prey.reduce((sum, z) => sum + z.population, 0)
  for (const zone of state.zones) {
    const role = state.animals.find((a) => a.id === zone.animalId)?.role
    const max = role === 'Depredador' ? 6 + totalPrey * 0.15 : 60
    zone.population += zone.population * 0.05 * (1 - zone.population / max)
    zone.population = Math.max(0, zone.population)
  }

  godDay(state, away)
  shamanDay(state)

  state.population = state.settlements.reduce((sum, s) => sum + s.population, 0)
  if (state.population === 0 && !state.extinct) {
    state.extinct = true
    addEvent(state, `${state.species.name || 'Tu especie'} se ha extinguido.`)
  }
}

export function terrainOf(state, x, y) {
  return terrainAt(state.planet, x, y, seaLevelOf(state.planet))
}

const seaLevels = new Map()
function seaLevelOf(planet) {
  const key = `${planet.seed}-${planet.water}`
  if (!seaLevels.has(key)) seaLevels.set(key, computeSeaLevel(planet))
  return seaLevels.get(key)
}

// Busca tierra firme cerca, a cierta distancia de los demás asentamientos.
export function findNewSpot(state, from) {
  const seaLevel = seaLevelOf(state.planet)
  let best = null
  for (let i = 0; i < 24; i++) {
    const angle = random(state) * Math.PI * 2
    const d = SETTLE_MIN_DISTANCE + random(state) * (SETTLE_MAX_DISTANCE - SETTLE_MIN_DISTANCE)
    const x = from.x + Math.cos(angle) * d
    const y = from.y + Math.sin(angle) * d
    if (x * x + y * y > 0.8 * 0.8) continue
    if (state.settlements.some((s) => distance(s, { x, y }) < SETTLE_MIN_DISTANCE)) continue
    const terrain = terrainAt(state.planet, x, y, seaLevel)
    if (terrain.land && terrain.fertility > 0.15 && (!best || terrain.fertility > best.fertility)) best = { x, y, fertility: terrain.fertility }
  }
  return best
}
