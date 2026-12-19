import { useEffect, useRef, useState } from 'react'
import WorldView from './ui/WorldView.jsx'
import { loadGame, saveGame } from './save/saveStore.js'

const SAVE_SLOT = 'main'

export default function App() {
  const workerRef = useRef(null)
  const [simState, setSimState] = useState(null)
  const [status, setStatus] = useState('')

  useEffect(() => {
    const worker = new Worker(new URL('./sim/worker.js', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event) => {
      if (event.data.type === 'state') {
        setSimState(event.data.state)
      }
    }
    worker.postMessage({ type: 'start' })
    workerRef.current = worker

    return () => worker.terminate()
  }, [])

  async function handleSave() {
    await saveGame(SAVE_SLOT, simState)
    setStatus(`Guardado en el tick ${simState.tick}`)
  }

  async function handleLoad() {
    const saved = await loadGame(SAVE_SLOT)
    if (!saved) {
      setStatus('No hay ninguna partida guardada')
      return
    }
    workerRef.current.postMessage({ type: 'load', state: saved })
    setStatus(`Cargada la partida del tick ${saved.tick}`)
  }

  function handleReset() {
    workerRef.current.postMessage({ type: 'reset' })
    setStatus('Mundo reiniciado')
  }

  return (
    <div className="app">
      <WorldView />
      <aside className="side-panel">
        <h1>Juego de dios</h1>
        <p>Tick: {simState?.tick ?? '...'}</p>
        <p>Población: {simState?.population ?? '...'}</p>
        <div className="buttons">
          <button onClick={handleSave} disabled={!simState}>
            Guardar
          </button>
          <button onClick={handleLoad}>Cargar</button>
        </div>
        <button onClick={handleReset}>Reiniciar</button>
        <p className="status">{status}</p>
      </aside>
    </div>
  )
}
