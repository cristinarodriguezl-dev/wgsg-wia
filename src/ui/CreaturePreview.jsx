import { useEffect, useRef } from 'react'
import { drawPixelCreatureBig } from '../render/pixelCreature.js'
import { drawPixelMini } from '../render/pixelArt.js'

// Dibuja una criatura en pixel art: tu especie en grande y con detalle;
// los animales, con su dibujo del mapa ampliado.
export default function CreaturePreview({ creature, size = 120 }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const source = creature.role ? drawPixelMini(creature).canvas : drawPixelCreatureBig(creature)
    const target = canvasRef.current
    target.width = source.width
    target.height = source.height
    target.getContext('2d').drawImage(source, 0, 0)
  }, [creature])

  return <canvas ref={canvasRef} className="creature-canvas pixelated" style={{ width: size, height: size, objectFit: 'contain' }} />
}
