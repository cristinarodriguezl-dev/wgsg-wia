// El chamán: el único habitante con nombre propio. Vive en el asentamiento más grande que te conoce,
// guarda recuerdos y, cuando muere, otro ocupa su lugar y hereda parte de ellos.
// Aquí solo están sus datos; lo que dice sale de la IA o de las frases de src/data/shamanPhrases.js.
import { addEvent, random } from './simulation.js'

const MIN_LIFE_DAYS = 300 // jugando, un día son 20 segundos
const EXTRA_LIFE_DAYS = 200
const MAX_MEMORIES = 8
const MAX_INHERITED = 3

const NAME_START = ['Na', 'Ti', 'Ola', 'Mai', 'Su', 'Ke', 'Bru', 'Iza', 'Lo', 'Ya']
const NAME_END = ['ru', 'mek', 'li', 'sha', 'no', 'ven', 'dra', 'yo', 'ri', 'kan']

const TEMPERAMENTS = [
  'habla con calma y mide cada palabra',
  'tiene sentido del humor y se ríe de sí mismo',
  'es de pocas palabras y muy directo',
  'es soñador y ve señales en todo',
  'es protector y se preocupa por los suyos',
  'es curioso y hace muchas preguntas',
]
const FEMALE = { 'tiene sentido del humor y se ríe de sí mismo': 'tiene sentido del humor y se ríe de sí misma' }
const asFemale = (text) => FEMALE[text] ?? text.replace('directo', 'directa').replace('soñador', 'soñadora').replace('protector', 'protectora').replace('curioso', 'curiosa')

const pick = (state, list) => list[Math.floor(random(state) * list.length)]

export const shamanTitle = (shaman) => (shaman.female ? 'chamana' : 'chamán')

function createShaman(state, settlement, previous = null) {
  const female = random(state) < 0.5
  let name
  do name = pick(state, NAME_START) + pick(state, NAME_END)
  while (name === previous?.name)
  const temperament = pick(state, TEMPERAMENTS)
  return {
    id: (previous?.id ?? 0) + 1,
    name,
    female,
    temperament: female ? asFemale(temperament) : temperament,
    settlementId: settlement.id,
    sinceDay: state.day,
    dies: state.day + MIN_LIFE_DAYS + Math.floor(random(state) * EXTRA_LIFE_DAYS),
    memories: [],
    inherited: previous ? inheritedFrom(previous) : [],
  }
}

// Pasan los recuerdos más recientes de quien muere y, si queda hueco, los que ya venían de antes.
function inheritedFrom(previous) {
  const own = previous.memories.slice(0, MAX_INHERITED - (previous.inherited.length ? 1 : 0)).map((m) => `${previous.name} contaba: ${m.text}`)
  return [...own, ...previous.inherited].slice(0, MAX_INHERITED)
}

// Si algo se repite, se queda solo la última vez: así la lluvia de cada semana no borra lo demás.
function remember(shaman, day, text) {
  const others = shaman.memories.filter((m) => m.text !== text)
  shaman.memories = [{ day, text }, ...others].slice(0, MAX_MEMORIES)
}

// Se llama una vez al día, después de que haya pasado todo lo demás.
export function shamanDay(state) {
  const believers = state.settlements.filter((s) => s.knowsGod && s.population > 0).sort((a, b) => b.population - a.population)
  if (!believers.length) {
    // Si ya nadie te conoce, no hay con quién hablar.
    state.shaman = null
    return
  }
  const shaman = state.shaman
  if (!shaman) {
    state.shaman = createShaman(state, believers[0])
    addEvent(state, `${state.shaman.name}, ${shamanTitle(state.shaman)} de ${believers[0].name}, quiere hablar contigo.`)
    return
  }
  const home = believers.find((s) => s.id === shaman.settlementId)
  if (home && state.day < shaman.dies) {
    // Recuerda lo que pasó ayer en su asentamiento. Lo de hoy aún puede no haber terminado.
    const mentionsHome = new RegExp(`\\b${home.name}\\b`)
    for (const event of state.events) {
      if (event.day === state.day - 1 && mentionsHome.test(event.text)) remember(shaman, event.day, event.text)
    }
    return
  }
  const next = createShaman(state, home ?? believers[0], shaman)
  state.shaman = next
  const from = home ?? believers[0]
  addEvent(state, `${shaman.name} ya no está. ${next.name} es ${next.female ? 'la nueva chamana' : 'el nuevo chamán'} de ${from.name} y guarda sus recuerdos.`)
}

// Al terminar una conversación, el chamán recuerda algo de lo que le dijiste.
export function rememberTalk(state, shamanId, words) {
  const shaman = state.shaman
  if (!shaman || shaman.id !== shamanId || !words) return
  remember(shaman, state.day, `Mi dios me dijo: «${words.slice(0, 100)}».`)
}

function ageOf(state, shaman) {
  const lived = (state.day - shaman.sinceDay) / (shaman.dies - shaman.sinceDay)
  return lived < 0.33 ? 'joven' : lived < 0.75 ? 'de mediana edad' : 'de edad avanzada'
}

const BELIEFS = {
  good: 'Es un dios bondadoso.',
  terrible: 'Es un dios terrible.',
  neutral: 'No es ni bueno ni malo.',
  jealous: 'No quiere que recéis a otros.',
  tolerant: 'No le importa que recéis a otros.',
  much: 'Quiere que le recéis mucho.',
  normal: 'Quiere que le recéis lo justo.',
  little: 'Quiere que le recéis poco.',
}

const NOW = {
  rain: 'Llueve.',
  sun: 'Hace días de sol.',
  flood: 'Hay una inundación.',
  drought: 'Hay sequía.',
  build: 'Estáis construyendo un templo a tu dios.',
  explore: 'Un grupo ha salido a explorar.',
  idols: 'Algunos rezan a otros dioses.',
  safe: 'Nadie sale por miedo a los depredadores.',
}

// La ficha que se manda con cada mensaje: quién es, cómo está su asentamiento y qué recuerda.
export function shamanCard(state) {
  const shaman = state.shaman
  const home = shaman && state.settlements.find((s) => s.id === shaman.settlementId)
  if (!home) return null
  return {
    name: shaman.name,
    female: shaman.female,
    age: ageOf(state, shaman),
    temperament: shaman.temperament,
    species: state.species.name,
    settlement: home.name,
    godName: state.god.name,
    faith: Math.round(home.faith),
    love: Math.round(home.love),
    fear: Math.round(home.fear),
    beliefs: Object.values(state.god.beliefs).map((b) => BELIEFS[b]).filter(Boolean),
    population: home.population,
    foodDays: Math.floor(home.food / Math.max(1, home.population)),
    now: Object.keys(home.effects).map((e) => NOW[e]).filter(Boolean),
    memories: shaman.memories.map((m) => `Hace ${state.day - m.day} días: ${m.text}`),
    inherited: shaman.inherited,
  }
}
