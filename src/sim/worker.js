// Simulación del mundo. Corre en un Web Worker, aparte de la pantalla.
// No importa nada de React ni de PixiJS: solo habla con la interfaz por mensajes.

const TICKS_PER_SECOND = 5

let state = null
let intervalId = null

function createInitialState(world) {
  return {
    planet: world.planet,
    species: world.species,
    animals: world.animals,
    tick: 0,
    population: 10,
  }
}

function step() {
  state.tick += 1
  // Provisional hasta el paso 3: la población crece un poco cada 25 ticks (unos 5 segundos).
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
    case 'new':
      // Mundo recién creado en los editores.
      state = createInitialState(message.world)
      self.postMessage({ type: 'state', state })
      start()
      break
    case 'load':
      // Partida guardada.
      state = message.state
      self.postMessage({ type: 'state', state })
      start()
      break
    case 'stop':
      stop()
      break
  }
}
