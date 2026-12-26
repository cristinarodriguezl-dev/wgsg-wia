import { useEffect, useRef, useState } from 'react'
import MainMenu from './ui/MainMenu.jsx'
import PlanetEditor from './ui/PlanetEditor.jsx'
import CreatureEditor from './ui/CreatureEditor.jsx'
import GameScreen from './ui/GameScreen.jsx'
import { DEFAULT_PLANET } from './data/planetOptions.js'
import { DEFAULT_CREATURE } from './data/creatureParts.js'
import { PREDEFINED_ANIMALS } from './data/animals.js'
import { hasSavedGame, loadGame, saveGame } from './save/saveStore.js'

const SAVE_SLOT = 'main'
const SETTINGS_KEY = 'god-game-settings'

// Opciones de accesibilidad y giro automático de la aldea. Se guardan en el navegador para la próxima vez.
const DEFAULT_SETTINGS = { largeText: false, reducedMotion: false, autoRotate: true }

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export default function App() {
  const workerRef = useRef(null)
  const [screen, setScreen] = useState('menu')
  const [hasSave, setHasSave] = useState(false)
  const [planet, setPlanet] = useState(DEFAULT_PLANET)
  const [creature, setCreature] = useState(DEFAULT_CREATURE)
  // Lo que se dibuja: solo cambia al crear o cargar un mundo, no en cada tick.
  const [world, setWorld] = useState(null)
  const [simState, setSimState] = useState(null)
  const [status, setStatus] = useState('')
  const [welcome, setWelcome] = useState(null)
  const [speed, setSpeed] = useState(1)
  const [settings, setSettings] = useState(loadSettings)

  // La letra grande se aplica a toda la página con una clase en <html>.
  useEffect(() => {
    document.documentElement.classList.toggle('large-text', settings.largeText)
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    const worker = new Worker(new URL('./sim/worker.js', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event) => {
      if (event.data.type === 'state') {
        setSimState(event.data.state)
      } else if (event.data.type === 'welcome') {
        setWelcome(event.data.welcome)
      }
    }
    workerRef.current = worker
    hasSavedGame(SAVE_SLOT).then(setHasSave)

    return () => worker.terminate()
  }, [])

  function startNewGame() {
    setPlanet({ ...DEFAULT_PLANET, seed: Math.floor(Math.random() * 1000000) })
    setCreature(DEFAULT_CREATURE)
    setScreen('planet')
  }

  function createWorld() {
    const newWorld = {
      planet,
      species: { ...creature, name: creature.name.trim() },
      animals: PREDEFINED_ANIMALS,
    }
    setWorld(newWorld)
    setSimState(null)
    setStatus('')
    setWelcome(null)
    setSpeed(1)
    workerRef.current.postMessage({ type: 'new', world: newWorld })
    setScreen('game')
  }

  async function continueGame() {
    const save = await loadGame(SAVE_SLOT)
    if (!save) return
    const saved = save.data
    setWorld({ planet: saved.planet, species: saved.species, animals: saved.animals })
    setSimState(null)
    setStatus('')
    setWelcome(null)
    setSpeed(1)
    workerRef.current.postMessage({ type: 'load', state: saved, awayMs: Date.now() - (save.savedAt ?? Date.now()) })
    setScreen('game')
  }

  async function handleSave() {
    await saveGame(SAVE_SLOT, simState)
    setHasSave(true)
    setStatus(`Guardado en el tick ${simState.tick}`)
  }

  // Lo que hace el jugador como dios se lo manda a la simulación.
  function handleAction(action) {
    workerRef.current.postMessage({ type: 'action', action })
  }

  function changeSpeed(value) {
    setSpeed(value)
    workerRef.current.postMessage({ type: 'speed', speed: value })
  }

  function goToMenu() {
    workerRef.current.postMessage({ type: 'stop' })
    setScreen('menu')
  }

  return (
    <div className="app">
      {screen === 'menu' && (
        <MainMenu hasSave={hasSave} onNewGame={startNewGame} onContinue={continueGame} />
      )}
      {screen === 'planet' && (
        <PlanetEditor
          planet={planet}
          onChange={setPlanet}
          onBack={() => setScreen('menu')}
          onNext={() => setScreen('creature')}
        />
      )}
      {screen === 'creature' && (
        <CreatureEditor
          creature={creature}
          onChange={setCreature}
          onBack={() => setScreen('planet')}
          onNext={createWorld}
        />
      )}
      {screen === 'game' && world && (
        <GameScreen
          world={world}
          simState={simState}
          status={status}
          onSave={handleSave}
          onMenu={goToMenu}
          onAction={handleAction}
          speed={speed}
          onSpeed={changeSpeed}
          settings={settings}
          onSettings={setSettings}
          welcome={welcome}
          onCloseWelcome={() => setWelcome(null)}
        />
      )}
    </div>
  )
}
