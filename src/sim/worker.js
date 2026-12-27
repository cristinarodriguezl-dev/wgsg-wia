// Simulación del mundo. Corre en un Web Worker, aparte de la pantalla.
// No importa nada de React ni de PixiJS: solo habla con la interfaz por mensajes.
import { createInitialState, step, stepAway, upgradeState, TICKS_PER_SECOND } from './simulation.js'
import { applyAction, welcomeMessage } from './god.js'
import { applyCheat } from './cheats.js'
import { rememberTalk } from './shaman.js'

// Mientras no juegas el mundo sigue, pero mucho más lento: un día del juego cada 4 horas reales
// (jugando es un día cada 20 segundos). Se calcula de golpe al volver, así que no hace falta un servidor encendido.
const AWAY_DAY_MS = 4 * 60 * 60 * 1000
const REAL_DAY_MS = 24 * 60 * 60 * 1000
const MAX_AWAY_DAYS = 6 * 365 // tope de un año real, para que cargar nunca se eternice

let state = null
let intervalId = null
// Velocidad del tiempo: 0 es pausa; 2 y 4 hacen 2 o 4 ticks de golpe en cada vuelta.
// Así la pantalla recibe el estado siempre al mismo ritmo, vaya rápido o lento.
let speed = 1

function tick() {
  if (speed === 0) return
  for (let i = 0; i < speed; i++) step(state)
  self.postMessage({ type: 'state', state })
}

function start() {
  if (intervalId !== null) return
  intervalId = setInterval(tick, 1000 / TICKS_PER_SECOND)
}

function stop() {
  clearInterval(intervalId)
  intervalId = null
}

// Simula de golpe los días que no estabas y prepara la bienvenida.
function catchUp(awayMs) {
  // Lo que no llega a un día entero se apunta para la próxima vez.
  const total = Math.max(0, awayMs) + (state.awayCarryMs ?? 0)
  const days = Math.min(MAX_AWAY_DAYS, Math.floor(total / AWAY_DAY_MS))
  state.awayCarryMs = total % AWAY_DAY_MS
  if (days < 1) return null
  const before = { population: state.population, settlements: state.settlements.length, day: state.day }
  for (let i = 0; i < days; i++) stepAway(state)
  return {
    days,
    message: welcomeMessage(state),
    population: [before.population, state.population],
    settlements: [before.settlements, state.settlements.length],
    events: state.events.filter((e) => e.day > before.day).slice(0, 6),
  }
}

self.onmessage = (event) => {
  const message = event.data
  switch (message.type) {
    case 'new':
      // Mundo recién creado en los editores.
      state = createInitialState(message.world)
      speed = 1
      self.postMessage({ type: 'state', state })
      start()
      break
    case 'load': {
      // Partida guardada (las antiguas se completan con lo que les falte).
      state = upgradeState(message.state)
      speed = 1
      const welcome = catchUp(message.awayMs ?? 0)
      self.postMessage({ type: 'state', state })
      if (welcome) self.postMessage({ type: 'welcome', welcome })
      start()
      break
    }
    case 'action':
      // Lo que hace el jugador como dios: se aplica y se manda el estado enseguida.
      if (!state) break
      applyAction(state, message.action)
      self.postMessage({ type: 'state', state })
      break
    case 'talked':
      // Ha terminado una conversación con el chamán.
      if (state) rememberTalk(state, message.shamanId, message.words)
      break
    case 'cheat': {
      if (!state) break
      // "Volver tras X días" usa el mismo cálculo que al cargar la partida.
      const away = message.cheat.type === 'away'
      const welcome = away ? catchUp(message.cheat.realDays * REAL_DAY_MS) : null
      if (!away) applyCheat(state, message.cheat)
      self.postMessage({ type: 'state', state })
      if (welcome) self.postMessage({ type: 'welcome', welcome })
      break
    }
    case 'speed':
      speed = message.speed
      break
    case 'stop':
      stop()
      break
  }
}
