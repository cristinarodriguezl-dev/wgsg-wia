import { useEffect, useRef } from 'react'
import { createWorldRenderer } from '../render/worldRenderer.js'
import ZoomButtons from './ZoomButtons.jsx'
import { useResize } from './useResize.js'

// Hueco donde PixiJS dibuja el planeta.
// Se vuelve a crear solo si cambia el mundo; en cada tick solo se actualizan los marcadores.
// Los avisos (onSelectSettlement, onPickPoint, onTap, onHover) se guardan en refs para que
// el dibujo, que se crea una sola vez, llame siempre a la versión más reciente.
export default function WorldView({ world, simState, onSelectSettlement, onPickPoint, onTap, onHover, reducedMotion }) {
  const containerRef = useRef(null)
  const rendererRef = useRef(null)
  const stateRef = useRef(simState)
  const handlers = useRef({})
  const ready = Boolean(simState)

  useEffect(() => {
    stateRef.current = simState
    handlers.current = { onSelectSettlement, onPickPoint, onTap, onHover }
    rendererRef.current?.setPicking(Boolean(onPickPoint))
    rendererRef.current?.setReducedMotion(Boolean(reducedMotion))
    rendererRef.current?.update(simState)
  })

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    createWorldRenderer(containerRef.current, world, stateRef.current, {
      onSelect: (id) => handlers.current.onSelectSettlement?.(id),
      // Si hay que elegir un sitio del planeta (para mudarse), aquí está a quién avisar.
      onPick: (x, y) => handlers.current.onPickPoint?.(x, y),
      onTap: (thing) => handlers.current.onTap?.(thing),
      onHover: (thing) => handlers.current.onHover?.(thing),
      reducedMotion,
    }).then((created) => {
      if (cancelled) {
        created.destroy()
      } else {
        rendererRef.current = created
        created.setPicking(Boolean(handlers.current.onPickPoint))
        created.update(stateRef.current)
      }
    })

    return () => {
      cancelled = true
      rendererRef.current?.destroy()
      rendererRef.current = null
    }
    // reducedMotion se aplica en vivo con setReducedMotion; no hace falta recrear.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, ready])

  useResize(containerRef, (width, height) => rendererRef.current?.resize(width, height))

  return (
    <>
      <div className="world-view" ref={containerRef} />
      <ZoomButtons onZoom={(factor) => rendererRef.current?.zoomBy(factor)} />
    </>
  )
}
