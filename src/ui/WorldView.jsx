import { useEffect, useRef } from 'react'
import { createWorldRenderer } from '../render/worldRenderer.js'

// Hueco de la pantalla donde PixiJS dibuja el mundo.
export default function WorldView() {
  const containerRef = useRef(null)

  useEffect(() => {
    let renderer = null
    let cancelled = false

    createWorldRenderer(containerRef.current).then((created) => {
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
  }, [])

  return <div className="world-view" ref={containerRef} />
}
