// Simulación del mundo. Corre en un Web Worker, aparte de la pantalla.
// No importa nada de React ni de PixiJS: solo habla con la interfaz por mensajes.

const TICKS_PER_SECOND = 5

let state = createInitialState()
let intervalId = null

function createInitialState() {
  return {
    tick: 0,
    population: 10,
  }
}

function step() {
  state.tick += 1
  // Prueba: la población crece un poco cada 25 ticks (unos 5 segundos).
  if (state.tick % 25 === 0) {
    state.population += 1
  }
  self.postMessage({ type: 'state', state })
}

function start() {
  if (intervalId !== null) return
  intervalId = setInterval(step, 1000 / TICKS_PER_SECOND)
}

function stop() {
  clearInterval(intervalId)
  intervalId = null
}

self.onmessage = (event) => {
  const message = event.data
  switch (message.type) {
    case 'start':
      start()
      break
    case 'stop':
      stop()
      break
    case 'load':
      // Sustituye el estado actual por uno guardado.
      state = { ...createInitialState(), ...message.state }
      self.postMessage({ type: 'state', state })
      break
    case 'reset':
      state = createInitialState()
      self.postMessage({ type: 'state', state })
      break
  }
}
