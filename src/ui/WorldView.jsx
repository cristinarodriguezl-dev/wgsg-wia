import { useEffect, useRef } from 'react'
import { createWorldRenderer } from '../render/worldRenderer.js'

// Hueco donde PixiJS dibuja el planeta.
// Se vuelve a crear solo si cambia el mundo; en cada tick solo se actualizan los marcadores.
export default function WorldView({ world, simState, onSelectSettlement }) {
  const containerRef = useRef(null)
  const rendererRef = useRef(null)
  const stateRef = useRef(simState)
  const selectRef = useRef(onSelectSettlement)
  const ready = Boolean(simState)

  useEffect(() => {
    stateRef.current = simState
    selectRef.current = onSelectSettlement
    rendererRef.current?.update(simState)
  })

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    createWorldRenderer(containerRef.current, world, stateRef.current, (id) => selectRef.current(id)).then((created) => {
      if (cancelled) {
        created.destroy()
      } else {
        rendererRef.current = created
        created.update(stateRef.current)
      }
    })

    return () => {
      cancelled = true
      rendererRef.current?.destroy()
      rendererRef.current = null
    }
  }, [world, ready])

  return <div className="world-view" ref={containerRef} />
}
