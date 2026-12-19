import { useEffect, useRef } from 'react'
import { drawCreature } from '../render/creatureTexture.js'

// Dibuja una criatura con el mismo acabado que se usa en el mundo.
export default function CreaturePreview({ creature, size = 120 }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const ratio = window.devicePixelRatio || 1
    const frame = requestAnimationFrame(() => {
      if (canvasRef.current) drawCreature(canvasRef.current, creature, Math.round(size * ratio))
    })
    return () => cancelAnimationFrame(frame)
  }, [creature, size])

  return <canvas ref={canvasRef} className="creature-canvas" style={{ width: size, height: size }} />
}
