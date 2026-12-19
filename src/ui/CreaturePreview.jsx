import { useEffect, useRef } from 'react'
import { drawCreature } from '../render/creatureTexture.js'

// Dibuja una criatura con el mismo acabado que se usa en el mundo.
export default function CreaturePreview({ creature, size = 120 }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const offscreen = document.createElement('canvas')
    const ratio = window.devicePixelRatio || 1
    drawCreature(offscreen, creature, Math.round(size * ratio)).then(() => {
      if (cancelled || !canvasRef.current) return
      const target = canvasRef.current
      target.width = offscreen.width
      target.height = offscreen.height
      target.getContext('2d').drawImage(offscreen, 0, 0)
    })
    return () => {
      cancelled = true
    }
  }, [creature, size])

  return <canvas ref={canvasRef} className="creature-canvas" style={{ width: size, height: size }} />
}
