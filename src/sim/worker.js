// Simulación del mundo. Corre en un Web Worker, aparte de la pantalla.
// No importa nada de React ni de PixiJS: solo habla con la interfaz por mensajes.
import { createInitialState, step, upgradeState, TICKS_PER_DAY, TICKS_PER_SECOND } from './simulation.js'
import { applyAction, welcomeMessage } from './god.js'

// Al volver se simula el tiempo que has estado fuera, como mucho estos días.
const MAX_AWAY_DAYS = 30
const DAY_MS = (TICKS_PER_DAY / TICKS_PER_SECOND) * 1000

let state = null
let intervalId = null

function tick() {
  step(state)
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
  const days = Math.min(MAX_AWAY_DAYS, Math.floor(awayMs / DAY_MS))
  if (days < 1) return null
  const before = { population: state.population, settlements: state.settlements.length, events: state.events.length, day: state.day }
  for (let i = 0; i < days * TICKS_PER_DAY; i++) step(state)
  // Si a mitad te hicieron una pregunta, el tiempo se paró ahí.
  return {
    days: state.day - before.day,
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
      self.postMessage({ type: 'state', state })
      start()
      break
    case 'load': {
      // Partida guardada (las antiguas se completan con lo que les falte).
      state = upgradeState(message.state)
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
    case 'stop':
      stop()
      break
  }
}
