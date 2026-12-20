// Opciones del editor de criatura. Todo se dibuja en pixel art (src/render/pixelCreature.js):
// un cuerpo y, encima, las piezas que quieras combinar (orejas, cuernos, alas...).

export const BODY_OPTIONS = [
  { id: 'biped', label: 'Bípedo' },
  { id: 'quadruped', label: 'Cuadrúpedo' },
  { id: 'serpentine', label: 'Serpentino' },
  { id: 'radial', label: 'Radial' },
  { id: 'ethereal', label: 'Etéreo' },
  { id: 'amorphous', label: 'Amorfo' },
]

// Color principal de la criatura.
export const CREATURE_COLORS = [
  { id: 'sage', label: 'Salvia', hex: '#a9c79a' },
  { id: 'sand', label: 'Arena', hex: '#d8c3a0' },
  { id: 'ochre', label: 'Ocre', hex: '#c9973f' },
  { id: 'terracotta', label: 'Terracota', hex: '#c0714f' },
  { id: 'rose', label: 'Rosa empolvado', hex: '#d39b9b' },
  { id: 'olive', label: 'Oliva', hex: '#9aa463' },
  { id: 'teal', label: 'Turquesa', hex: '#5fa8a3' },
  { id: 'slate-blue', label: 'Azul pizarra', hex: '#7d95ba' },
  { id: 'lilac', label: 'Lila', hex: '#b39fcf' },
  { id: 'slate', label: 'Gris', hex: '#9aa0a8' },
  { id: 'cream', label: 'Crema', hex: '#efe6d2' },
]

// Color de los detalles (cresta, puntas de las antenas, mechón de la cola, orejas por dentro).
export const ACCENT_COLORS = [
  { id: 'pink', label: 'Rosa', hex: '#e8a0a4' },
  { id: 'gold', label: 'Dorado', hex: '#e8c36a' },
  { id: 'coral', label: 'Coral', hex: '#e8846a' },
  { id: 'sky', label: 'Celeste', hex: '#8ec5e8' },
  { id: 'violet', label: 'Violeta', hex: '#a98ad8' },
  { id: 'cream', label: 'Crema', hex: '#f4ecd8' },
]

// Color de los ojos (el iris).
export const EYE_COLORS = [
  { id: 'indigo', label: 'Añil', hex: '#4b3d7a' },
  { id: 'brown', label: 'Marrón', hex: '#7a5232' },
  { id: 'green', label: 'Verde', hex: '#3f8050' },
  { id: 'blue', label: 'Azul', hex: '#3a72b0' },
  { id: 'amber', label: 'Ámbar', hex: '#c98d24' },
  { id: 'red', label: 'Rojo', hex: '#b03a4c' },
]

// Rasgos con presupuesto de puntos: subir uno obliga a bajar otro.
export const TRAITS = [
  { key: 'intelligence', label: 'Inteligencia', hint: 'Inventa antes, pero crece más despacio.' },
  { key: 'sociability', label: 'Sociabilidad', hint: 'Forma aldeas más grandes y unidas.' },
  { key: 'strength', label: 'Fuerza', hint: 'Resiste mejor a depredadores y al mal tiempo.' },
]

export const TRAIT_MIN = 1
export const TRAIT_MAX = 5
export const TRAIT_BUDGET = 9

export const DEFAULT_CREATURE = {
  name: '',
  parts: { body: 'biped', extras: [] },
  colors: { main: '#a9c79a', accent: '#e8a0a4', eyes: '#4b3d7a' },
  traits: { intelligence: 3, sociability: 3, strength: 3 },
}
