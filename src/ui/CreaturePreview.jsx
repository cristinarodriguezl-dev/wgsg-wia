import { useEffect, useRef } from 'react'
import { drawCreature } from '../render/creatureImage.js'

// Dibuja una criatura igual que en el mundo.
export default function CreaturePreview({ creature, size = 120 }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const ratio = window.devicePixelRatio || 1
    const offscreen = document.createElement('canvas')
    drawCreature(offscreen, creature, Math.round(size * ratio)).then(() => {
      const target = canvasRef.current
      if (cancelled || !target) return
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
