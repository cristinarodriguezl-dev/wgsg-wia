// Utilidades de color compartidas por el editor (SVG) y el mundo (PixiJS).

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')
}

// Mezcla dos colores. amount = 0 devuelve "from", amount = 1 devuelve "to".
export function mixColors(from, to, amount) {
  const a = hexToRgb(from)
  const b = hexToRgb(to)
  return rgbToHex(a.map((value, i) => value + (b[i] - value) * amount))
}

export function darken(hex, amount = 0.25) {
  return mixColors(hex, '#3a3350', amount)
}
