// Opciones del editor de criatura. El dibujo de cada pieza está en render/creatureShapes.js.
// Las partes con required: true no se pueden quitar.

export const PART_SLOTS = [
  {
    key: 'body',
    label: 'Cuerpo',
    required: true,
    options: [
      { id: 'biped', label: 'Bípedo' },
      { id: 'quadruped', label: 'Cuadrúpedo' },
      { id: 'serpentine', label: 'Serpentino' },
      { id: 'radial', label: 'Radial' },
      { id: 'ethereal', label: 'Etéreo' },
      { id: 'amorphous', label: 'Amorfo' },
    ],
  },
  {
    key: 'eyes',
    label: 'Ojos',
    required: true,
    options: [
      { id: 'round', label: 'Redondos' },
      { id: 'almond', label: 'Rasgados' },
      { id: 'cyclops', label: 'Un ojo' },
      { id: 'stalk', label: 'De caracol' },
      { id: 'spider', label: 'De araña' },
      { id: 'compound', label: 'Compuestos' },
    ],
  },
  {
    key: 'limbs',
    label: 'Extremidades',
    required: true,
    options: [
      { id: 'legs', label: 'Piernas' },
      { id: 'claws', label: 'Garras' },
      { id: 'insect', label: 'De insecto' },
      { id: 'tentacles', label: 'Tentáculos' },
      { id: 'fins', label: 'Aletas' },
    ],
  },
  {
    key: 'mouth',
    label: 'Boca',
    options: [
      { id: 'none', label: 'Ninguna' },
      { id: 'line', label: 'Sencilla' },
      { id: 'beak', label: 'Pico' },
      { id: 'fangs', label: 'Colmillos' },
      { id: 'mandibles', label: 'Mandíbulas' },
    ],
  },
  {
    key: 'head',
    label: 'Cabeza',
    options: [
      { id: 'none', label: 'Nada' },
      { id: 'ears', label: 'Orejas' },
      { id: 'horns', label: 'Cuernos' },
      { id: 'antennae', label: 'Antenas' },
      { id: 'crest', label: 'Cresta' },
    ],
  },
  {
    key: 'tail',
    label: 'Cola',
    options: [
      { id: 'none', label: 'Ninguna' },
      { id: 'short', label: 'Corta' },
      { id: 'long', label: 'Larga' },
      { id: 'fin', label: 'De pez' },
    ],
  },
  {
    key: 'wings',
    label: 'Alas',
    options: [
      { id: 'none', label: 'Ninguna' },
      { id: 'feathers', label: 'De plumas' },
      { id: 'membrane', label: 'Membrana' },
      { id: 'insect', label: 'De insecto' },
    ],
  },
  {
    key: 'pattern',
    label: 'Patrón',
    options: [
      { id: 'none', label: 'Liso' },
      { id: 'spots', label: 'Manchas' },
      { id: 'stripes', label: 'Rayas' },
    ],
  },
]

// Colores que se pueden elegir para la criatura.
export const CREATURE_COLORS = [
  { id: 'sand', label: 'Arena', hex: '#d8c3a0' },
  { id: 'ochre', label: 'Ocre', hex: '#c9973f' },
  { id: 'terracotta', label: 'Terracota', hex: '#b8613f' },
  { id: 'rust', label: 'Óxido', hex: '#8e3b2c' },
  { id: 'olive', label: 'Oliva', hex: '#7d8a4a' },
  { id: 'moss', label: 'Musgo', hex: '#4f6b45' },
  { id: 'teal', label: 'Turquesa', hex: '#3f8a86' },
  { id: 'deep-blue', label: 'Azul profundo', hex: '#34507a' },
  { id: 'plum', label: 'Ciruela', hex: '#6b3f63' },
  { id: 'slate', label: 'Pizarra', hex: '#66707d' },
  { id: 'charcoal', label: 'Carbón', hex: '#34343c' },
  { id: 'bone', label: 'Hueso', hex: '#ebe3d2' },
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
  parts: {
    body: 'biped',
    eyes: 'round',
    limbs: 'legs',
    mouth: 'line',
    head: 'none',
    tail: 'none',
    wings: 'none',
    pattern: 'none',
  },
  colors: { main: '#b8613f', second: '#ebe3d2' },
  traits: { intelligence: 3, sociability: 3, strength: 3 },
}
