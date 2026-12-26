import { useEffect, useRef } from 'react'
import { createSettlementRenderer } from '../render/settlementRenderer.js'
import { HUNT_RANGE, DANGER_RANGE } from '../sim/simulation.js'
import ZoomButtons from './ZoomButtons.jsx'

// Vista de cerca de un asentamiento. Se crea al entrar y se actualiza en cada tick.
// onTap avisa de lo que se ha pulsado dentro (una casa, un habitante...) para enseñar su bocadillo.
export default function SettlementView({ world, simState, settlementId, onTap, reducedMotion }) {
  const containerRef = useRef(null)
  const rendererRef = useRef(null)
  const settlement = simState?.settlements.find((s) => s.id === settlementId)
  const settlementRef = useRef(settlement)
  const tapRef = useRef(onTap)

  useEffect(() => {
    settlementRef.current = settlement
    tapRef.current = onTap
    rendererRef.current?.setReducedMotion(Boolean(reducedMotion))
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
    createSettlementRenderer(containerRef.current, {
      settlement: current,
      species: world.species,
      planet: world.planet,
      nearbyAnimals,
      onTap: (thing) => tapRef.current?.(thing),
      reducedMotion,
    }).then((created) => {
      if (cancelled) {
        created.destroy()
      } else {
        rendererRef.current = created
      }
    })
    return () => {
      cancelled = true
      rendererRef.current?.destroy()
      rendererRef.current = null
    }
    // Solo se recrea al cambiar de asentamiento o si se muda a otro sitio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settlementId, world, settlement?.x, settlement?.y])

  return (
    <>
      <div className="world-view" ref={containerRef} />
      <ZoomButtons onZoom={(factor) => rendererRef.current?.zoomBy(factor)} />
    </>
  )
}
