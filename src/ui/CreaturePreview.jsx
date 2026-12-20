import { useEffect, useRef } from 'react'
import { drawPixelCreatureBig } from '../render/pixelCreature.js'

// Dibuja una criatura en pixel art en grande: tu especie (teñida con sus colores)
// o un animal (con su propio dibujo).
export default function CreaturePreview({ creature, size = 120 }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const source = drawPixelCreatureBig(creature)
    const target = canvasRef.current
    target.width = source.width
    target.height = source.height
    target.getContext('2d').drawImage(source, 0, 0)
  }, [creature])

  return <canvas ref={canvasRef} className="creature-canvas pixelated" style={{ width: size, height: size, objectFit: 'contain' }} />
}
