import { useEffect, useRef } from 'react'
import { drawPlanet } from '../render/planetTexture.js'

// Vista previa del planeta: el mismo dibujo que se usa en el mundo.
// Mientras se mueve una barra, solo se redibuja una vez por fotograma.
export default function PlanetPreview({ planet, size = 320 }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => drawPlanet(canvasRef.current, planet, size))
    return () => cancelAnimationFrame(frame)
  }, [planet, size])

  return <canvas ref={canvasRef} width={size} height={size} className="planet-canvas" />
}
