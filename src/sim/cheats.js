// Trucos para probar el juego sin tener que jugarlo. El panel solo sale en las cuentas de administrador.
// Cambian la partida de verdad: después la simulación sigue con lo que haya.
import { askNow, emptyFaith, emptyGod } from './god.js'
import { addEvent, findNewSpot, foundSettlement, stageOf, step, TICKS_PER_DAY } from './simulation.js'

export function applyCheat(state, cheat) {
  if (cheat.type === 'days') return skipDays(state, cheat.days)
  if (cheat.type === 'forget') return forgetGod(state)
  if (cheat.type === 'bond' && !cheat.settlementId) {
    // Desde el planeta se cambia a la vez en todos los que te conocen.
    for (const s of state.settlements) if (s.knowsGod) Object.assign(s, cheat.values)
    return
  }
  const s = state.settlements.find((x) => x.id === cheat.settlementId)
  if (!s) return
  if (cheat.type === 'bond') setBond(state, s, cheat.values)
  else if (cheat.type === 'population') setPopulation(state, s, cheat.population)
  else if (cheat.type === 'food') s.food = s.population * cheat.days
  else if (cheat.type === 'temple') setTemple(s, cheat.temple)
  else if (cheat.type === 'found') foundNearby(state, s)
  else if (cheat.type === 'talk') {
    meet(state, s)
    askNow(state, s, cheat.kind, cheat.id)
  }
}

// Pasan los días como si estuvieras jugando: si alguien te habla, el tiempo se para ahí.
function skipDays(state, days) {
  for (let i = 0; i < days * TICKS_PER_DAY; i++) step(state)
}

function meet(state, s) {
  if (s.knowsGod) return
  Object.assign(s, { knowsGod: true, doubt: 0, faith: 15, love: 15, fear: 5 })
  state.god.revealedDay ??= state.day
}

function setBond(state, s, values) {
  meet(state, s)
  Object.assign(s, values)
}

function setPopulation(state, s, population) {
  s.population = population
  s.stage = stageOf(population).id
  // Con comida para unos días, para que no se mueran de hambre nada más aparecer.
  s.food = Math.max(s.food, population * 3)
  state.population = state.settlements.reduce((sum, x) => sum + x.population, 0)
}

function setTemple(s, temple) {
  s.temple = temple
  delete s.effects.build
}

function foundNearby(state, s) {
  const spot = findNewSpot(state, s)
  if (!spot) return addEvent(state, `No hay sitio libre cerca de ${s.name}.`)
  const child = foundSettlement(state, spot.x, spot.y, 10, s)
  state.population += 10
  addEvent(state, `Aparece ${child.name} cerca de ${s.name}.`)
}

// Nadie te conoce y no recuerdan nada de ti, como al empezar. El templo desaparece con su fe.
function forgetGod(state) {
  state.god = emptyGod()
  for (const s of state.settlements) Object.assign(s, emptyFaith())
}
