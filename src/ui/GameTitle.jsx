import { useEffect, useRef } from 'react'
import { GLYPHS } from './titleGlyphs.js'

const NAME = import.meta.env.VITE_GAME_NAME
const LETTERS = [...NAME.toUpperCase()]
const HAS_ALL_LETTERS = LETTERS.every((letter) => GLYPHS[letter])

// Dorados y marrones de la paleta de la aldea, de arriba abajo.
const FACE = ['#ffd34e', '#e7c572', '#cc9c52', '#b98130', '#a6793b']
const LIGHT = '#fbe7a4'
const SIDE = ['#7c4229', '#532d24']
const OUTLINE = '#0b1020'

const HEIGHT = 16
const GAP = 2
const WIDTH = HAS_ALL_LETTERS ? LETTERS.reduce((sum, letter) => sum + GLYPHS[letter][0].length + GAP, -GAP) : 0

function drawTitle(ctx) {
  // Los píxeles llenos de todas las letras seguidas, dejando 1 de margen para el contorno.
  const pixels = []
  let left = 1
  for (const letter of LETTERS) {
    GLYPHS[letter].forEach((row, y) => [...row].forEach((cell, x) => cell === 'X' && pixels.push([left + x, y + 1])))
    left += GLYPHS[letter][0].length + GAP
  }
  const filled = new Set(pixels.map(([x, y]) => `${x},${y}`))
  const dot = (color, x, y, w = 1, h = 1) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  // De atrás adelante: contorno oscuro, canto de la letra (2 píxeles hacia abajo) y cara dorada.
  for (const [x, y] of pixels) dot(OUTLINE, x - 1, y - 1, 3, 3 + SIDE.length)
  for (let depth = SIDE.length; depth > 0; depth--) for (const [x, y] of pixels) dot(SIDE[depth - 1], x, y + depth)
  for (const [x, y] of pixels) {
    // La luz viene de arriba a la izquierda: se aclara el borde de ese lado.
    const lit = !filled.has(`${x},${y - 1}`) || (y < 9 && !filled.has(`${x - 1},${y}`))
    dot(lit ? LIGHT : FACE[Math.floor(((y - 1) * FACE.length) / HEIGHT)], x, y)
  }
}

// Nombre del juego dibujado en píxeles. Los lectores de pantalla leen el texto, no el dibujo.
export default function GameTitle() {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current) drawTitle(ref.current.getContext('2d'))
  }, [])
  if (!HAS_ALL_LETTERS) return <h1 className="screen-title">{NAME}</h1>
  return (
    <h1 className="game-title">
      <span className="visually-hidden">{NAME}</span>
      <canvas ref={ref} width={WIDTH + 2} height={HEIGHT + SIDE.length + 2} aria-hidden="true" />
    </h1>
  )
}
