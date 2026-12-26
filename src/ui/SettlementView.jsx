import { useEffect, useRef, useState } from 'react'
import { HUNT_RANGE, DANGER_RANGE } from '../sim/simulation.js'
import ZoomButtons from './ZoomButtons.jsx'
import { useResize } from './useResize.js'

// Vista de cerca de un asentamiento. Se crea al entrar y se actualiza en cada tick.
// onTap avisa de lo que se ha pulsado dentro (una casa, un habitante...) para enseñar su bocadillo.
// paused: hay un bocadillo abierto, así que la cámara deja de girar para que no se separe de lo pulsado.
export default function SettlementView({ world, simState, settlementId, onTap, reducedMotion, autoRotate, paused, onAutoRotate }) {
  const containerRef = useRef(null)
  const rendererRef = useRef(null)
  const settlement = simState?.settlements.find((s) => s.id === settlementId)
  const settlementRef = useRef(settlement)
  const tapRef = useRef(onTap)
  const [failed, setFailed] = useState(false)
  const turning = autoRotate && !paused && !reducedMotion

  useEffect(() => {
    settlementRef.current = settlement
    tapRef.current = onTap
    rendererRef.current?.setReducedMotion(Boolean(reducedMotion))
    rendererRef.current?.setAutoRotate(turning)
    if (settlement) rendererRef.current?.update(settlement)
  })

  useEffect(() => {
    const current = settlementRef.current
    if (!current) return
    // Animales que se ven desde aquí: las presas a tiro de caza y los depredadores cercanos.
    const nearbyAnimals = simState.zones
      .map((zone) => ({ zone, animal: world.animals.find((a) => a.id === zone.animalId) }))
      .filter(({ zone, animal }) => {
        const d = Math.hypot(zone.x - current.x, zone.y - current.y)
        return zone.population > 1 && (animal.role === 'Depredador' ? d < DANGER_RANGE : d < HUNT_RANGE)
      })
      .map(({ animal }) => ({ animal, role: animal.role }))

    let cancelled = false
    // La parte 3D se descarga la primera vez que se entra en un asentamiento, no al abrir el juego.
    import('../render/settlementRenderer.js')
      .then(({ createSettlementRenderer }) => {
        if (cancelled) return
        rendererRef.current = createSettlementRenderer(containerRef.current, {
          settlement: settlementRef.current ?? current,
          species: world.species,
          planet: world.planet,
          nearbyAnimals,
          onTap: (thing) => tapRef.current?.(thing),
          reducedMotion,
          autoRotate: turning,
        })
      })
      .catch((error) => {
        console.error('No se ha podido dibujar la aldea', error)
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      rendererRef.current?.destroy()
      rendererRef.current = null
    }
    // Solo se recrea al cambiar de asentamiento o si se muda a otro sitio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settlementId, world, settlement?.x, settlement?.y])

  useResize(containerRef, (width, height) => rendererRef.current?.resize(width, height))

  return (
    <>
      <div className="world-view" ref={containerRef} />
      {failed && <p className="view-error">No se ha podido dibujar la aldea en 3D en este navegador.</p>}
      <button
        className="turn-toggle"
        aria-label="Giro automático"
        aria-pressed={autoRotate && !reducedMotion}
        disabled={reducedMotion}
        title={autoRotate && !reducedMotion ? 'Quitar el giro automático' : 'Giro automático'}
        onClick={() => onAutoRotate(!autoRotate)}
      >
        ⟳
      </button>
      <ZoomButtons onZoom={(factor) => rendererRef.current?.zoomBy(factor)} />
    </>
  )
}
