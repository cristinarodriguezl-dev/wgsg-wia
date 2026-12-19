// Opciones del editor de criatura. Cada cuerpo es una imagen completa y los extras
// (cabeza, cola, alas) son imágenes sueltas que se colocan encima en sus "anclajes".
// Las imágenes están en public/creatures/. Una opción cuya imagen todavía no existe
// no se muestra en el editor, así que basta con añadir el archivo para que aparezca.
//
// Anclajes: posición dentro de la imagen del cuerpo, de 0 a 1 (0,0 = arriba a la izquierda).
// size: ancho del extra respecto al ancho del cuerpo.
// noExtras: huecos de extras que ese cuerpo no admite.

export const BODY_OPTIONS = [
  {
    id: 'biped',
    label: 'Bípedo',
    src: '/creatures/bodies/biped.png',
    anchors: { head: { x: 0.5, y: 0.03 }, tail: { x: 0.16, y: 0.74, flip: true, rotate: 10 }, wings: { x: 0.5, y: 0.5 } },
  },
  {
    id: 'quadruped',
    label: 'Cuadrúpedo',
    src: '/creatures/bodies/quadruped.png',
    anchors: {
      // Cabeza vista de lado y pequeña: las orejas más juntas y algo más abajo.
      head: { x: 0.2, y: 0.08, overrides: { ears: { scale: 0.55, y: 0.12 } } },
      tail: { x: 0.86, y: 0.42 },
      // Visto de lado: alas plegadas sobre la espalda, las dos visibles.
      // length/thickness: tamaño del ala plegada; rotate: grados (negativo = hacia arriba);
      // farX/farY/farRotate: desplazamiento del ala del otro lado.
      wings: {
        x: 0.55,
        y: 0.3,
        fold: { length: 0.95, thickness: 0.6, rotate: -14, farX: 0.04, farY: -0.04, farRotate: -10 },
      },
    },
  },
  {
    id: 'serpentine',
    label: 'Serpentino',
    // Ya tiene cola propia.
    noExtras: ['tail'],
    src: '/creatures/bodies/serpentine.png',
    anchors: { head: { x: 0.36, y: 0.04, overrides: { ears: { scale: 0.6, y: 0.08 } } }, tail: { x: 0.08, y: 0.7, flip: true, rotate: 55 }, wings: { x: 0.52, y: 0.42 } },
  },
  {
    id: 'radial',
    label: 'Radial',
    // Sus tentáculos no dejan sitio para una cola.
    noExtras: ['tail'],
    src: '/creatures/bodies/radial.png',
    anchors: { head: { x: 0.5, y: 0.03 }, tail: { x: 0.76, y: 0.5 }, wings: { x: 0.5, y: 0.35 } },
  },
  {
    id: 'ethereal',
    label: 'Etéreo',
    src: '/creatures/bodies/ethereal.png',
    anchors: { head: { x: 0.45, y: 0.05 }, tail: { x: 0.72, y: 0.5 }, wings: { x: 0.5, y: 0.3 } },
  },
  {
    id: 'amorphous',
    label: 'Amorfo',
    src: '/creatures/bodies/amorphous.png',
    anchors: { head: { x: 0.4, y: 0.06 }, tail: { x: 0.86, y: 0.76 }, wings: { x: 0.5, y: 0.4 } },
  },
]

// Extras opcionales. layer: 'back' se dibuja detrás del cuerpo, 'front' delante.
export const EXTRA_SLOTS = [
  {
    key: 'head',
    label: 'Cabeza',
    anchor: 'head',
    layer: 'front',
    pivot: { x: 0.5, y: 0.9 },
    options: [
      { id: 'horns', label: 'Cuernos', src: '/creatures/extras/horns.png', size: 0.45 },
      { id: 'antennae', label: 'Antenas', src: '/creatures/extras/antennae.png', size: 0.4 },
      { id: 'crest', label: 'Cresta', src: '/creatures/extras/crest.png', size: 0.35 },
      { id: 'ears', label: 'Orejas', src: '/creatures/extras/ears.png', size: 0.8, pivot: { x: 0.5, y: 0.8 } },
    ],
  },
  {
    key: 'tail',
    label: 'Cola',
    anchor: 'tail',
    layer: 'back',
    pivot: { x: 0.06, y: 0.5 },
    // Sin color de extras elegido, la cola toma el color medio del cuerpo.
    matchBody: true,
    options: [
      { id: 'short', label: 'Corta', src: '/creatures/extras/tail-short.png', size: 0.4 },
      { id: 'long', label: 'Larga', src: '/creatures/extras/tail-long.png', size: 0.46 },
      { id: 'fin', label: 'De pez', src: '/creatures/extras/tail-fin.png', size: 0.45 },
    ],
  },
  {
    key: 'wings',
    label: 'Alas',
    anchor: 'wings',
    layer: 'back',
    options: [
      { id: 'feathers', label: 'De plumas', src: '/creatures/extras/wings-feathers.png', size: 1.5 },
      { id: 'membrane', label: 'Membrana', src: '/creatures/extras/wings-membrane.png', size: 1.6, joint: 0.6 },
      { id: 'insect', label: 'De insecto', src: '/creatures/extras/wings-insect.png', size: 1.4, foldFrom: 0.535 },
    ],
  },
]

// Colores para teñir la criatura. "Original" deja los colores de la imagen.
export const CREATURE_COLORS = [
  { id: 'original', label: 'Original', hex: null },
  { id: 'sand', label: 'Arena', hex: '#d8c3a0' },
  { id: 'ochre', label: 'Ocre', hex: '#c9973f' },
  { id: 'terracotta', label: 'Terracota', hex: '#b8613f' },
  { id: 'rose', label: 'Rosa empolvado', hex: '#c98f8f' },
  { id: 'olive', label: 'Oliva', hex: '#8f9a5a' },
  { id: 'sage', label: 'Salvia', hex: '#9db39a' },
  { id: 'teal', label: 'Turquesa', hex: '#4f9a96' },
  { id: 'slate-blue', label: 'Azul pizarra', hex: '#6b84a8' },
  { id: 'lilac', label: 'Lila', hex: '#a58fbf' },
  { id: 'slate', label: 'Gris', hex: '#8a919b' },
  { id: 'cream', label: 'Crema', hex: '#efe6d2' },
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
  parts: { body: 'biped', head: 'none', tail: 'none', wings: 'none' },
  colors: { main: null, second: null },
  traits: { intelligence: 3, sociability: 3, strength: 3 },
}
