// Simulación del mundo. Corre en un Web Worker, aparte de la pantalla.
// No importa nada de React ni de PixiJS: solo habla con la interfaz por mensajes.
import { createInitialState, step, upgradeState } from './simulation.js'

const TICKS_PER_SECOND = 5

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

self.onmessage = (event) => {
  const message = event.data
  switch (message.type) {
    case 'new':
      // Mundo recién creado en los editores.
      state = createInitialState(message.world)
      self.postMessage({ type: 'state', state })
      start()
      break
    case 'load':
      // Partida guardada (las antiguas se completan con lo que les falte).
      state = upgradeState(message.state)
      self.postMessage({ type: 'state', state })
      start()
      break
    case 'stop':
      stop()
      break
  }
}
