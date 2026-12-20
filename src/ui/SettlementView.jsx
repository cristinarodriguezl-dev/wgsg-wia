import { useEffect, useRef } from 'react'
import { createSettlementRenderer } from '../render/settlementRenderer.js'
import { HUNT_RANGE, DANGER_RANGE } from '../sim/simulation.js'

// Vista de cerca de un asentamiento. Se crea al entrar y se actualiza en cada tick.
export default function SettlementView({ world, simState, settlementId }) {
  const containerRef = useRef(null)
  const rendererRef = useRef(null)
  const settlement = simState?.settlements.find((s) => s.id === settlementId)
  const settlementRef = useRef(settlement)

  useEffect(() => {
    settlementRef.current = settlement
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

  return <div className="world-view" ref={containerRef} />
}
