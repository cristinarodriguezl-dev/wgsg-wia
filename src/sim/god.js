// Relación de la especie con el dios (el jugador). Funciones puras sobre el estado, como simulation.js.
// No hay energía ni recargas: lo que limita al dios es el propio mundo.
// - Solo puede actuar de verdad donde creen en él; donde no, cada milagro es un intento de revelarse.
// - Repetir lluvia o sol en el mismo sitio acaba en inundación o sequía.
// - Los milagros que se repiten impresionan cada vez menos.
// - Si les pide demasiado, se cansan: sube el miedo y baja el amor.
import { addEvent, canSplit, distance, findNewSpot, foundSettlement, HUNT_RANGE, DANGER_RANGE, random, randomRound, terrainOf } from './simulation.js'

// Duraciones en días y umbrales.
const REPEAT_THRESHOLD = 0.6 // si el mismo milagro sigue "reciente" por encima de esto, se pasa (inunda o seca)
const REQUEST_WAIT_DAYS = 5 // si no contestas en estos días, sienten que los ignoras
const SPREAD_RANGE = 0.35
const MOVE_RANGE = 0.45

// Ritmo de la relación: sube poco a poco con los milagros y se apaga despacio.
const MIRACLE_LOVE = 2.5 // amor que da un milagro bueno la primera vez
const MIRACLE_FAITH = 1.9
const NEIGHBOUR_SHARE = 0.4 // parte de ese amor y esa fe que llega a los creyentes de alrededor
const WONDER_FADE = 0.9 // cada día se olvida un 10% de los milagros recientes, y vuelven a impresionar
const LOVE_FADE = 0.997 // el amor baja un 0,3% al día
const LOVE_WEIGHT = 0.95 // cuánto pesan el amor y el miedo en la fe
const FEAR_WEIGHT = 0.5

const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, v))

// ---------- Datos de cada asentamiento ----------

export function emptyFaith() {
  return {
    knowsGod: false,
    faith: 0,
    love: 0,
    fear: 0,
    fatigue: 0,
    doubt: 0,
    temple: false,
    recent: { rain: 0, sun: 0, all: 0 },
    effects: {},
    disobeyedDay: -99,
    strikeTick: 0,
  }
}

// Un grupo que se marcha se lleva lo que creen sus padres.
export function inheritFaith(parent) {
  const faith = emptyFaith()
  if (parent?.knowsGod) {
    Object.assign(faith, { knowsGod: true, faith: parent.faith * 0.9, love: parent.love, fear: parent.fear })
  }
  return faith
}

export function emptyGod() {
  return { name: null, beliefs: {}, pending: null, nextRequestDay: 12, lastPendingDay: 0, revealedDay: null, rejectedNames: 0 }
}

const knowing = (state) => state.settlements.filter((s) => s.knowsGod)

// Media de fe, amor y miedo entre los asentamientos que te conocen (pesada por habitantes).
export function speciesBond(state) {
  const list = knowing(state)
  const people = list.reduce((sum, s) => sum + s.population, 0)
  if (!people) return null
  const avg = (key) => list.reduce((sum, s) => sum + s[key] * s.population, 0) / people
  return { faith: avg('faith'), love: avg('love'), fear: avg('fear'), settlements: list.length }
}

export const godName = (state) => state.god.name ?? 'su dios'

// Multiplicadores que la relación con el dios aplica a la vida diaria del asentamiento.
export function modifiersOf(s) {
  const e = s.effects
  let gather = 1
  let births = 1 + (s.knowsGod ? s.love / 400 : 0)
  if (e.rain) gather *= 1.35
  if (e.sun) {
    gather *= 1.15
    births *= 1.6
  }
  if (e.flood) gather *= 0.6
  if (e.drought) gather *= 0.5
  if (e.build) gather *= 0.8
  if (e.children) births *= 1.8
  if (e.store) births *= 0.5
  return { gather, births, hunt: !e.noHunt, split: !e.noSplit, safe: Boolean(e.safe), storeCap: e.store ? 2 : 1 }
}

// ---------- Lo que puede hacer el jugador en un asentamiento ----------

const MIRACLES = [
  { id: 'rain', label: 'Lluvia' },
  { id: 'sun', label: 'Sol' },
  { id: 'lightning', label: 'Rayo' },
]

// Lo que el dios puede pedir a un habitante. Cuanto más cambia el mundo, más relación hace falta.
// "need" devuelve por qué todavía no se puede, o null si ya se puede.
const notEnough = 'Aún no creen lo bastante en ti'
const COMMANDS = [
  { id: 'worship', label: 'Adoradme más', fatigue: 20, need: (s) => (s.faith < 20 ? notEnough : null) },
  { id: 'offering', label: 'Haced una ofrenda', fatigue: 10, need: (s) => (s.faith < 25 ? notEnough : null) },
  { id: 'store', label: 'Guardad comida', fatigue: 15, need: (s) => (s.faith < 30 ? notEnough : null) },
  {
    id: 'children',
    label: 'Tened más hijos',
    fatigue: 25,
    need: (s) => (s.faith < 40 ? notEnough : s.love < 40 && s.fear < 50 ? 'Necesitan quererte o temerte más' : null),
  },
  {
    id: 'explore',
    label: 'Explorad',
    fatigue: 25,
    need: (s) => (s.faith < 50 ? notEnough : s.love < 50 && s.fear < 60 ? 'Necesitan quererte o temerte más' : null),
  },
  {
    id: 'temple',
    label: 'Levantad un templo',
    fatigue: 30,
    need: (s) => (s.faith < 60 ? notEnough : s.love < 60 && s.fear < 70 ? 'Necesitan quererte o temerte más' : null),
  },
  {
    // Mudarse es lo que más cambia: o te adoran de verdad, o te tienen terror.
    id: 'move',
    label: 'Mudaos',
    fatigue: 35,
    need: (s) => ((s.faith > 80 && s.love > 80) || s.fear > 80 ? null : 'Solo lo harían por mucha fe y amor, o por terror'),
  },
]

// Lo que ya están haciendo no se puede pedir otra vez.
function busyReason(id, s) {
  const e = s.effects
  if (id === 'temple' && s.temple) return 'Ya tienen templo'
  if (id === 'temple' && e.build) return 'Ya lo están construyendo'
  if (id === 'temple' && s.stage === 'camp') return 'Un campamento no puede levantar un templo'
  if (id === 'worship' && e.worship) return 'Ya te están adorando más'
  if (id === 'store' && e.store) return 'Ya están guardando comida'
  if (id === 'children' && e.children) return 'Ya están en ello'
  if (id === 'explore' && e.explore) return 'Ya han salido a explorar'
  return null
}

// Lista para la interfaz, con el motivo cuando algo no se puede.
export function actionsFor(state, s) {
  const miracles = MIRACLES.map((m) => ({ ...m, enabled: true }))
  if (!s.knowsGod) return { reveal: true, miracles, commands: [] }
  const commands = COMMANDS.map((c) => {
    const reason = c.need(s) ?? busyReason(c.id, s)
    return { id: c.id, label: c.label, enabled: !reason, reason }
  })
  return { reveal: false, miracles, commands }
}

// Punto de entrada de todas las órdenes que llegan de la interfaz.
export function applyAction(state, action) {
  if (action.type === 'answer') return answerPending(state, action.option)
  if (action.type === 'ignore') return ignorePending(state)
  const s = state.settlements.find((x) => x.id === action.settlementId)
  if (!s) return
  if (action.type === 'reveal') reveal(state, s)
  else if (action.type === 'miracle') miracle(state, s, action.miracle)
  else if (action.type === 'command') command(state, s, action.command, action)
}

// ---------- Revelarse ----------

function becomeKnown(state, s, values) {
  Object.assign(s, { knowsGod: true, doubt: 0 }, values)
  if (state.god.revealedDay === null) state.god.revealedDay = state.day
}

// Hablarles directamente: pueden creerte o no. Los más listos creen antes en algo que no ven.
function reveal(state, s) {
  if (s.knowsGod) return
  const chance = (0.25 + state.species.traits.intelligence * 0.05) * (1 - s.doubt / 100)
  if (random(state) < chance) {
    becomeKnown(state, s, { faith: 15, love: 12, fear: 5 })
    addEvent(state, `En ${s.name} han oído tu voz y creen en ti.`)
  } else {
    s.doubt = clamp(s.doubt + 30)
    addEvent(state, `En ${s.name} han oído una voz, pero no la creen.`)
  }
}

// Un milagro donde no te conocen es tu forma de presentarte. Casi siempre funciona, pero no siempre.
function revealByMiracle(state, s, type) {
  const chance = 0.8 * (1 - s.doubt / 200)
  if (random(state) < chance) {
    const values = type === 'lightning' ? { faith: 15, love: 0, fear: 35 } : { faith: 15, love: 15, fear: 3 }
    becomeKnown(state, s, values)
    addEvent(state, `En ${s.name} han visto tu poder: ya saben que existes.`)
    return true
  }
  s.doubt = clamp(s.doubt + 15)
  addEvent(state, `En ${s.name} lo atribuyen a la suerte.`)
  return false
}

// ---------- Milagros ----------

function nearbyZones(state, s, role, range) {
  return state.zones.filter((z) => distance(z, s) < range && state.animals.find((a) => a.id === z.animalId)?.role === role)
}

function clearWeather(e) {
  for (const key of ['rain', 'sun', 'flood', 'drought']) delete e[key]
}

export function miracle(state, s, type) {
  const known = s.knowsGod
  // Lo fuerte que es el milagro depende de cuánto crean en ti allí.
  const power = known ? 0.5 + s.faith / 100 : 0.7
  const wonder = 1 / (1 + s.recent.all)
  const e = s.effects
  let gainLove = 0
  let gainFaith = 0

  if (type === 'rain' || type === 'sun') {
    const tooMuch = s.recent[type] >= REPEAT_THRESHOLD
    s.recent[type] += 1
    if (type === 'rain' && tooMuch) {
      // El tiempo es uno cada vez: lo nuevo sustituye a lo anterior.
      clearWeather(e)
      e.flood = 3
      const lost = randomRound(state, s.population * 0.03)
      s.population -= lost
      s.food *= 0.6
      addEvent(state, `Demasiada lluvia: ${s.name} se inunda${lost ? ` y mueren ${lost}` : ''}.`)
      if (known) Object.assign(s, { love: clamp(s.love - 8), fear: clamp(s.fear + 8) })
    } else if (type === 'sun' && tooMuch) {
      clearWeather(e)
      e.drought = 4
      addEvent(state, `Demasiado sol: llega la sequía a ${s.name}.`)
      if (known) Object.assign(s, { love: clamp(s.love - 8), fear: clamp(s.fear + 4) })
    } else if (type === 'rain') {
      clearWeather(e)
      e.rain = 1 + Math.round(2 * power)
      for (const z of nearbyZones(state, s, 'Presa', HUNT_RANGE)) z.population = Math.min(60, z.population * 1.15)
      addEvent(state, `Llueve sobre ${s.name}.`)
      gainLove = MIRACLE_LOVE
      gainFaith = MIRACLE_FAITH
    } else {
      clearWeather(e)
      e.sun = 1 + Math.round(2 * power)
      addEvent(state, `Días de sol en ${s.name}.`)
      gainLove = MIRACLE_LOVE
      gainFaith = MIRACLE_FAITH
    }
  } else if (type === 'lightning') {
    const lost = Math.min(s.population, Math.max(1, Math.round(s.population * 0.06 * power)))
    s.population -= lost
    s.food *= 0.6
    s.strikeTick = state.tick
    addEvent(state, `Un rayo cae sobre ${s.name}: mueren ${lost}.`)
    if (known) {
      const deserved = state.day - s.disobeyedDay <= 15 || s.effects.idols
      const nature = state.god.beliefs.nature
      s.fear = clamp(s.fear + 15)
      if (deserved) {
        s.faith = clamp(s.faith + 4)
        s.love = clamp(s.love - 3)
        addEvent(state, `En ${s.name} lo entienden como un castigo justo.`)
      } else if (nature === 'good') {
        s.faith = clamp(s.faith - 10)
        s.love = clamp(s.love - 15)
        addEvent(state, `En ${s.name} dudan: no eres el dios bondadoso que creían.`)
      } else if (nature === 'terrible') {
        s.faith = clamp(s.faith + 3)
        s.love = clamp(s.love - 4)
      } else {
        s.faith = clamp(s.faith + 1)
        s.love = clamp(s.love - 8)
      }
    }
  }
  s.recent.all += 1

  if (!known) {
    revealByMiracle(state, s, type)
    return
  }
  if (gainLove) {
    // Un dios terrible que de pronto ayuda impresiona, pero se le quiere menos.
    const loveFactor = state.god.beliefs.nature === 'terrible' ? 0.6 : 1
    const love = gainLove * wonder * loveFactor
    const faith = gainFaith * wonder
    Object.assign(s, { love: clamp(s.love + love), faith: clamp(s.faith + faith) })
    // Los creyentes de alrededor también lo ven, aunque les impresiona menos.
    for (const o of knowing(state)) {
      if (o === s || distance(o, s) > SPREAD_RANGE) continue
      Object.assign(o, { love: clamp(o.love + love * NEIGHBOUR_SHARE), faith: clamp(o.faith + faith * NEIGHBOUR_SHARE) })
    }
  }
}

// ---------- Pedirles cosas ----------

function command(state, s, id, action) {
  const def = COMMANDS.find((c) => c.id === id)
  const available = actionsFor(state, s).commands.find((c) => c.id === id)
  if (!def || !available?.enabled) return
  let target = null
  if (id === 'move') {
    target = checkMoveTarget(state, s, action.x, action.y)
    if (!target) {
      addEvent(state, `Los de ${s.name} no pueden ir allí.`)
      return
    }
  }
  const bond = Math.max(s.love, s.fear)
  const chance = clamp(0.1 + (s.faith / 100) * 0.6 + (bond / 100) * 0.5 - (s.fatigue / 100) * 0.8, 0, 0.95)
  if (random(state) >= chance) {
    s.disobeyedDay = state.day
    addEvent(state, s.fatigue > 50 ? `${s.name} se niega: están cansados de tus peticiones.` : `${s.name} no te hace caso.`)
    return
  }
  // Obedecen. Si ya estaban cansados, es un abuso: más miedo y menos amor.
  const abused = s.fatigue > 60
  s.fatigue = clamp(s.fatigue + def.fatigue)
  if (abused || s.fear > s.love) {
    s.fear = clamp(s.fear + (abused ? 6 : 3))
    s.love = clamp(s.love - (abused ? 6 : 3))
  }
  if (id === 'worship') {
    s.effects.worship = 6
    addEvent(state, `${s.name} te adorará más estos días.`)
  } else if (id === 'offering') {
    s.food *= 0.8
    Object.assign(s, { faith: clamp(s.faith + 2), fear: clamp(s.fear + 1) })
    addEvent(state, `${s.name} te hace una ofrenda.`)
  } else if (id === 'store') {
    s.effects.store = 10
    addEvent(state, `${s.name} empieza a guardar comida.`)
  } else if (id === 'children') {
    s.effects.children = 10
    addEvent(state, `En ${s.name} quieren tener más crías.`)
  } else if (id === 'explore') {
    s.effects.explore = 6
    addEvent(state, `Un grupo de ${s.name} sale a explorar.`)
  } else if (id === 'temple') {
    s.effects.build = 12
    addEvent(state, `${s.name} empieza a levantarte un templo.`)
  } else if (id === 'move') {
    const lost = randomRound(state, s.population * 0.02)
    s.population -= lost
    s.food *= 0.6
    s.x = target.x
    s.y = target.y
    s.fertility = target.fertility
    s.temple = false
    addEvent(state, `${s.name} se muda a donde les pediste${lost ? `; ${lost} no llegan` : ''}.`)
  }
}

export function checkMoveTarget(state, s, x, y) {
  if (x == null || distance(s, { x, y }) > MOVE_RANGE || x * x + y * y > 0.85 * 0.85) return null
  if (state.settlements.some((o) => o !== s && distance(o, { x, y }) < 0.08)) return null
  const terrain = terrainOf(state, x, y)
  if (!terrain.land || terrain.fertility < 0.1) return null
  return { x, y, fertility: terrain.fertility }
}

// ---------- Preguntas y peticiones del pueblo ----------

const NAME_SYLLABLES = ['o', 'ru', 'ae', 'th', 'an', 'il', 'u', 'mor', 'sa', 'el', 'yr', 'ka', 'on', 'is']

function proposeName(state) {
  const base = (state.species.name || 'Ser').toLowerCase().replace(/[^a-záéíóúñ]/g, '')
  const root = base.slice(0, 2 + Math.floor(random(state) * 2))
  let name = root
  const extra = 1 + Math.floor(random(state) * 2)
  for (let i = 0; i < extra; i++) name += NAME_SYLLABLES[Math.floor(random(state) * NAME_SYLLABLES.length)]
  return name[0].toUpperCase() + name.slice(1)
}

// Preguntas con las que la especie te va conociendo. Lo que contestes queda como sus creencias.
const QUESTIONS = [
  {
    id: 'nature',
    label: '¿Cómo eres?',
    when: (state, bond) => state.day >= state.god.revealedDay + 5 && bond,
    text: () => 'Tus fieles se preguntan cómo eres. ¿Eres un dios bondadoso o terrible?',
    options: [
      { label: 'Bondadoso', value: 'good', text: 'Ahora creen que eres un dios bondadoso.' },
      { label: 'Terrible', value: 'terrible', text: 'Ahora creen que eres un dios terrible.' },
      { label: 'Ni lo uno ni lo otro', value: 'neutral', text: 'Aceptan que no eres ni bueno ni malo.' },
    ],
  },
  {
    id: 'name',
    label: 'Ponerte un nombre',
    when: (state, bond) => !state.god.name && bond && bond.faith >= 25,
    text: (state) => `Tus fieles quieren darte un nombre y proponen «${state.god.pending?.proposal}». ¿Te gusta?`,
    options: [
      { label: 'Me gusta', value: 'yes' },
      { label: 'Que piensen otro', value: 'no' },
    ],
  },
  {
    id: 'jealous',
    label: '¿Te importa que recen a otros?',
    when: (state, bond) => state.god.beliefs.nature && bond && bond.faith >= 20,
    text: () => 'Algunos rezan también a los espíritus del bosque. ¿Te importa?',
    options: [
      { label: 'Solo a mí', value: 'jealous', text: 'Ahora saben que eres un dios celoso.' },
      { label: 'Me da igual', value: 'tolerant', text: 'Saben que no te importa que recen a otros.' },
    ],
  },
  {
    id: 'worship',
    label: '¿Cuánto quieres que te recen?',
    when: (state, bond) => state.god.beliefs.jealous && bond && bond.faith >= 30,
    text: () => '¿Cuánto quieres que te recemos?',
    options: [
      { label: 'Mucho', value: 'much', text: 'Rezarán mucho. Creerán más en ti, pero se cansarán antes.' },
      { label: 'Lo justo', value: 'normal', text: 'Rezarán lo justo.' },
      { label: 'Poco', value: 'little', text: 'Rezarán poco. Te querrán más, pero su fe se apaga antes.' },
    ],
  },
]

// Peticiones con dilema: un asentamiento te pide algo y las dos salidas tienen su precio.
const REQUESTS = [
  {
    id: 'hunger',
    label: 'Pasan hambre',
    when: (state, s) => s.food < s.population * 1.5,
    text: (s) => `En ${s.name} pasan hambre y te piden ayuda.`,
    options: [
      { label: 'Enviar lluvia', apply: (state, s) => miracle(state, s, 'rain') },
      {
        label: 'Que cacen más',
        apply: (state, s) => {
          const zone = nearbyZones(state, s, 'Presa', HUNT_RANGE).sort((a, b) => b.population - a.population)[0]
          if (!zone || zone.population < 5) {
            s.love = clamp(s.love - 5)
            addEvent(state, `En ${s.name} salen a cazar, pero no encuentran nada.`)
            return
          }
          const caught = Math.round(zone.population * 0.15)
          zone.population -= caught
          s.food += caught * 6
          addEvent(state, `${s.name} caza ${caught} animales y llena la despensa.`)
        },
      },
    ],
  },
  {
    id: 'predators',
    label: 'Depredadores cerca',
    when: (state, s) => nearbyZones(state, s, 'Depredador', DANGER_RANGE).some((z) => z.population > 2),
    text: (s) => `Los depredadores rondan ${s.name}. ¿Qué deben hacer?`,
    options: [
      {
        label: 'Que los ahuyenten',
        apply: (state, s) => {
          const zone = nearbyZones(state, s, 'Depredador', DANGER_RANGE)[0]
          if (random(state) < 0.5 + state.species.traits.strength * 0.08) {
            zone.population *= 0.6
            addEvent(state, `${s.name} ahuyenta a los depredadores.`)
          } else {
            const lost = Math.min(s.population, 2 + Math.floor(random(state) * 3))
            s.population -= lost
            addEvent(state, `${s.name} se enfrenta a los depredadores y pierde a ${lost}.`)
          }
        },
      },
      {
        label: 'Que no salgan',
        apply: (state, s) => {
          s.effects.safe = 15
          s.effects.noHunt = 15
          addEvent(state, `${s.name} se queda cerca de casa y deja de cazar.`)
        },
      },
    ],
  },
  {
    id: 'split',
    label: 'Un grupo quiere marcharse',
    when: (state, s) => s.stage !== 'camp' && s.population > 40 && !s.effects.noSplit && canSplit(state, s),
    text: (s) => `Un grupo de ${s.name} quiere marcharse a fundar su propio hogar.`,
    options: [
      {
        label: 'Bendecir la partida',
        apply: (state, s) => {
          const spot = findNewSpot(state, s)
          s.love = clamp(s.love + 3)
          if (!spot) return addEvent(state, `El grupo de ${s.name} no encuentra dónde ir.`)
          const leaving = Math.round(s.population * 0.3)
          s.population -= leaving
          const child = foundSettlement(state, spot.x, spot.y, leaving, s)
          addEvent(state, `Con tu bendición, ${leaving} dejan ${s.name} y fundan ${child.name}.`)
        },
      },
      {
        label: 'Que se queden',
        apply: (state, s) => {
          s.effects.noSplit = 40
          Object.assign(s, { fatigue: clamp(s.fatigue + 15), fear: clamp(s.fear + 5), love: clamp(s.love - 5) })
          addEvent(state, `El grupo de ${s.name} se queda, a regañadientes.`)
        },
      },
    ],
  },
  {
    id: 'feast',
    label: 'Quieren hacer una fiesta',
    when: (state, s) => s.food > s.population * 5,
    text: (s) => `${s.name} quiere celebrar una fiesta en tu honor con la comida guardada.`,
    options: [
      {
        label: 'Que la celebren',
        apply: (state, s) => {
          s.food *= 0.5
          Object.assign(s, { love: clamp(s.love + 4), faith: clamp(s.faith + 3) })
          addEvent(state, `Gran fiesta en ${s.name} en tu honor.`)
        },
      },
      {
        label: 'Que guarden la comida',
        apply: (state, s) => {
          Object.assign(s, { love: clamp(s.love - 2), faith: clamp(s.faith + 1) })
        },
      },
    ],
  },
  {
    id: 'sickness',
    label: 'Hay una enfermedad',
    when: (state, s) => s.population >= 15 && random(state) < 0.3,
    text: (s) => `Una enfermedad se extiende por ${s.name}.`,
    options: [
      {
        label: 'Que aíslen a los enfermos',
        apply: (state, s) => {
          const lost = randomRound(state, s.population * 0.05)
          s.population -= lost
          addEvent(state, `${s.name} aísla a los enfermos${lost ? `; mueren ${lost}` : ''}.`)
        },
      },
      {
        label: 'Que confíen en ti',
        apply: (state, s) => {
          if (random(state) < 0.5) {
            s.faith = clamp(s.faith + 5)
            addEvent(state, `La enfermedad pasa de largo en ${s.name}. Lo ven como obra tuya.`)
          } else {
            const lost = randomRound(state, s.population * 0.15)
            s.population -= lost
            Object.assign(s, { faith: clamp(s.faith - 8), love: clamp(s.love - 5) })
            addEvent(state, `La enfermedad se lleva a ${lost} en ${s.name}. Dudan de ti.`)
          }
        },
      },
    ],
  },
  {
    id: 'offering',
    label: 'Ofrecerte animales',
    when: (state, s) => nearbyZones(state, s, 'Presa', HUNT_RANGE).some((z) => z.population > 20),
    text: (s) => `${s.name} quiere ofrecerte animales en sacrificio.`,
    options: [
      {
        label: 'Aceptar la ofrenda',
        apply: (state, s) => {
          const zone = nearbyZones(state, s, 'Presa', HUNT_RANGE).sort((a, b) => b.population - a.population)[0]
          zone.population -= Math.min(zone.population, 10)
          Object.assign(s, { faith: clamp(s.faith + 3), fear: clamp(s.fear + 2) })
        },
      },
      { label: 'Rechazarla', apply: (state, s) => (s.love = clamp(s.love + 3)) },
    ],
  },
  {
    id: 'dispute',
    label: 'Dos familias se pelean',
    when: (state, s) => s.population >= 25 && canSplit(state, s),
    text: (s) => `Dos familias de ${s.name} se pelean por las tierras.`,
    options: [
      {
        label: 'Que una se vaya',
        apply: (state, s) => {
          const spot = findNewSpot(state, s)
          if (!spot) return addEvent(state, `La familia de ${s.name} no encuentra dónde ir y se queda.`)
          const leaving = Math.max(3, Math.round(s.population * 0.15))
          s.population -= leaving
          const child = foundSettlement(state, spot.x, spot.y, leaving, s)
          addEvent(state, `Una familia de ${s.name} se marcha y funda ${child.name}.`)
        },
      },
      {
        label: 'Que compartan',
        apply: (state, s) => Object.assign(s, { fatigue: clamp(s.fatigue + 10), love: clamp(s.love + 2) }),
      },
    ],
  },
  {
    id: 'idols',
    label: 'Rezan a otros dioses',
    when: (state, s) => state.god.beliefs.jealous === 'jealous' && (s.faith < 35 || (s.fear > 60 && s.love < 25)) && !s.effects.idols,
    text: (s) => `En ${s.name} algunos han empezado a rezar a otros dioses.`,
    options: [
      {
        label: 'Castigarlos',
        apply: (state, s) => {
          s.effects.idols = 15
          miracle(state, s, 'lightning')
        },
      },
      {
        label: 'Perdonarlos',
        apply: (state, s) => Object.assign(s, { love: clamp(s.love + 3), faith: clamp(s.faith - 5) }),
      },
    ],
  },
]

// Mientras una pregunta o petición espera respuesta (y no la has dejado para luego), el tiempo se para.
export const isBlocking = (state) => Boolean(state.god?.pending && !state.god.pending.ignored)

export function pendingView(state) {
  const p = state.god.pending
  if (!p) return null
  const list = p.kind === 'question' ? QUESTIONS : REQUESTS
  const def = list.find((d) => d.id === p.id)
  const s = state.settlements.find((x) => x.id === p.settlementId)
  return {
    kind: p.kind,
    ignored: Boolean(p.ignored),
    settlementId: p.settlementId,
    settlementName: s?.name,
    text: p.kind === 'question' ? def.text(state) : def.text(s),
    options: def.options.map((o) => o.label),
  }
}

// Ignorar: el tiempo sigue y queda en el margen para contestar luego (las peticiones caducan).
function ignorePending(state) {
  const p = state.god.pending
  if (!p || p.ignored) return
  p.ignored = true
  p.askedDay = state.day
}

function answerPending(state, option) {
  const p = state.god.pending
  if (!p) return
  state.god.pending = null
  state.god.lastPendingDay = state.day
  if (p.kind === 'question') {
    const def = QUESTIONS.find((q) => q.id === p.id)
    const choice = def.options[option]
    if (!choice) return
    if (p.id === 'name') {
      if (choice.value === 'yes') {
        state.god.name = p.proposal
        addEvent(state, `Tu especie te llama ${p.proposal}.`)
      } else {
        state.god.rejectedNames += 1
        addEvent(state, `Tus fieles pensarán otro nombre para ti.`)
      }
    } else {
      state.god.beliefs[p.id] = choice.value
      addEvent(state, choice.text)
    }
    // Que les respondas los acerca a ti.
    for (const s of knowing(state)) s.faith = clamp(s.faith + 1)
    return
  }
  const def = REQUESTS.find((r) => r.id === p.id)
  const s = state.settlements.find((x) => x.id === p.settlementId)
  if (!s || !def.options[option]) return
  s.faith = clamp(s.faith + 1)
  def.options[option].apply(state, s)
}

// Para el panel de trucos: todo lo que pueden decirte y si ahora mismo tiene sentido
// (sin animales cerca no hay a quién ahuyentar ni qué ofrecer).
export function talksFor(state, s) {
  const needs = {
    predators: () => nearbyZones(state, s, 'Depredador', DANGER_RANGE).length > 0,
    offering: () => nearbyZones(state, s, 'Presa', HUNT_RANGE).length > 0,
  }
  return [
    ...QUESTIONS.map((q) => ({ kind: 'question', id: q.id, label: q.label, possible: true })),
    ...REQUESTS.map((r) => ({ kind: 'request', id: r.id, label: r.label, possible: needs[r.id]?.() ?? true })),
  ]
}

// Hace que te digan algo ya, sin esperar a que se den las condiciones.
export function askNow(state, s, kind, id) {
  if (!talksFor(state, s).some((t) => t.kind === kind && t.id === id && t.possible)) return
  state.god.pending = { kind, id, settlementId: s.id, askedDay: state.day }
  if (id === 'name') state.god.pending.proposal = proposeName(state)
}

function updatePending(state) {
  const god = state.god
  const bond = speciesBond(state)
  if (god.pending) {
    // Las peticiones caducan: si no contestas, se sienten ignorados. Las preguntas esperan.
    const p = god.pending
    const s = state.settlements.find((x) => x.id === p.settlementId)
    if (!s || !s.knowsGod) god.pending = null
    else if (p.kind === 'request' && state.day - p.askedDay > REQUEST_WAIT_DAYS) {
      god.pending = null
      god.lastPendingDay = state.day
      Object.assign(s, { faith: clamp(s.faith - 4), love: clamp(s.love - 4) })
      addEvent(state, `${s.name} se siente ignorado: no respondiste.`)
    }
    return
  }
  // Una cosa cada vez y con calma entre una y otra: te van conociendo poco a poco.
  if (!bond || state.day - god.lastPendingDay < 5) return
  for (const q of QUESTIONS) {
    if (q.id !== 'name' && god.beliefs[q.id]) continue
    if (!q.when(state, bond)) continue
    // La pregunta la trae alguien del asentamiento más grande que te conoce.
    const from = knowing(state).sort((a, b) => b.population - a.population)[0]
    god.pending = { kind: 'question', id: q.id, settlementId: from.id, askedDay: state.day }
    if (q.id === 'name') god.pending.proposal = proposeName(state)
    return
  }
  if (state.day < god.nextRequestDay) return
  const candidates = knowing(state).filter((s) => s.faith >= 15)
  if (!candidates.length) return
  const s = candidates[Math.floor(random(state) * candidates.length)]
  const options = REQUESTS.filter((r) => r.when(state, s))
  if (!options.length) return
  const r = options[Math.floor(random(state) * options.length)]
  god.pending = { kind: 'request', id: r.id, settlementId: s.id, askedDay: state.day }
  god.nextRequestDay = state.day + 8 + Math.floor(random(state) * 9)
}

// Los exploradores vuelven: a veces encuentran un buen sitio y se quedan allí.
function explorersReturn(state, s) {
  const spot = s.population >= 8 ? findNewSpot(state, s) : null
  if (!spot) return addEvent(state, `Los exploradores de ${s.name} vuelven sin encontrar nada.`)
  const leaving = Math.max(3, Math.round(s.population * 0.15))
  s.population -= leaving
  const child = foundSettlement(state, spot.x, spot.y, leaving, s)
  addEvent(state, `Los exploradores de ${s.name} encuentran buena tierra y fundan ${child.name}.`)
}

// ---------- Un día ----------

export function godDay(state, away = false) {
  const beliefs = state.god.beliefs
  for (const s of state.settlements) {
    for (const key of Object.keys(s.effects)) {
      s.effects[key] -= 1
      if (s.effects[key] <= 0) {
        delete s.effects[key]
        if (key === 'build') {
          s.temple = true
          addEvent(state, `${s.name} termina tu templo.`)
        }
        if (key === 'explore') explorersReturn(state, s)
      }
    }
    s.recent.rain *= 0.9
    s.recent.sun *= 0.9
    s.recent.all *= WONDER_FADE
    s.doubt = clamp(s.doubt - 1)
    s.fatigue = clamp(s.fatigue - 1.5 + (beliefs.worship === 'much' ? 0.5 : 0) + (s.effects.worship ? 3 : 0))
    if (!s.knowsGod) continue

    // Si no intervienes, todo se va apagando: el amor poco a poco y el miedo antes (más despacio si eres terrible).
    s.love *= LOVE_FADE
    s.fear *= beliefs.nature === 'terrible' ? 0.985 : 0.97
    if (s.effects.worship && s.fatigue > 60) Object.assign(s, { love: clamp(s.love - 1), fear: clamp(s.fear + 1) })

    // La fe se mueve hacia lo que sienten por ti; rezar en el altar la mantiene viva.
    const target = Math.min(100, s.love * LOVE_WEIGHT + s.fear * FEAR_WEIGHT)
    const prayer = { much: 1.5, little: 0.5 }[beliefs.worship] ?? 1
    s.faith += (target - s.faith) * 0.02
    s.faith += (s.temple ? 0.25 : 0.1) * prayer - (s.temple ? 0.07 : 0.15)
    if (s.effects.worship) s.faith += 0.4
    if (s.fear > 60 && s.love < 20) s.faith -= 0.5
    s.faith = clamp(s.faith)

    if (s.faith < 3) {
      Object.assign(s, { knowsGod: false, doubt: 50, love: 0, fear: 0 })
      addEvent(state, `En ${s.name} ya no creen en ${godName(state)}.`)
    }
  }

  // Los que no te conocen oyen hablar de ti a sus vecinos creyentes.
  const believers = knowing(state).filter((s) => s.faith >= 40)
  for (const s of state.settlements) {
    if (s.knowsGod || s.doubt > 30) continue
    if (believers.some((b) => distance(b, s) < SPREAD_RANGE) && random(state) < 0.02) {
      becomeKnown(state, s, { faith: 10, love: 10, fear: 3 })
      addEvent(state, `La noticia de ${godName(state)} llega a ${s.name}.`)
    }
  }

  if (away) holdPending(state)
  else updatePending(state)
}

// Sin conexión nadie te pregunta nada nuevo y lo que estaba pendiente espera a que vuelvas, sin caducar.
function holdPending(state) {
  const p = state.god.pending
  if (!p) return
  const s = state.settlements.find((x) => x.id === p.settlementId)
  if (!s?.knowsGod) state.god.pending = null
  else p.askedDay += 1
}

// ---------- Bienvenida al volver ----------

export function welcomeMessage(state) {
  const bond = speciesBond(state)
  if (!bond) return 'Tu especie aún no sabe que existes.'
  const name = state.god.name
  if (bond.love >= 50) return name ? `¡${name} ha vuelto! Te hemos echado de menos.` : '¡Has vuelto! Te hemos echado de menos.'
  if (bond.fear >= 50 && bond.love < 30) return `${name ?? 'Nuestro dios'} ha vuelto... Hemos rezado cada día, de verdad.`
  if (bond.faith < 20) return 'Algunos ya creían que no existías.'
  return name ? `Bienvenido de nuevo, ${name}. Te esperábamos.` : 'Bienvenido de nuevo. Te esperábamos.'
}
