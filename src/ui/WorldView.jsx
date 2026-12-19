import { useEffect, useRef } from 'react'
import { createWorldRenderer } from '../render/worldRenderer.js'

// Hueco de la pantalla donde PixiJS dibuja el mundo.
// Se vuelve a crear solo si cambia el mundo (planeta, especie o animales).
export default function WorldView({ world }) {
  const containerRef = useRef(null)

  useEffect(() => {
    let renderer = null
    let cancelled = false

    createWorldRenderer(containerRef.current, world).then((created) => {
      if (cancelled) {
        created.destroy()
      } else {
        renderer = created
      }
    })

    return () => {
      cancelled = true
      renderer?.destroy()
    }
  }, [world])

  return <div className="world-view" ref={containerRef} />
}
