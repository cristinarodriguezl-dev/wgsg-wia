// Opciones del editor de criatura. Cada cuerpo es una imagen completa, y cada cuerpo tiene
// unas pocas variantes, también imágenes completas (con orejas, con cuernos, con alas...),
// hechas con el generador a partir del cuerpo básico para que todo quede integrado.
// Las imágenes están en public/creatures/bodies/. Una variante cuya imagen todavía no existe
// no se muestra en el editor, así que basta con añadir el archivo para que aparezca.

// Variantes posibles. El archivo de una variante es {cuerpo}-{variante}.png.
export const VARIANTS = {
  ears: 'Con orejas',
  horns: 'Con cuernos',
  antennae: 'Con antenas',
  crest: 'Con cresta',
  wings: 'Con alas',
  tail: 'Con cola',
}

const body = (id, label, variants) => ({
  id,
  label,
  src: `/creatures/bodies/${id}.png`,
  variants: variants.map((v) => ({ id: v, label: VARIANTS[v], src: `/creatures/bodies/${id}-${v}.png` })),
})

export const BODY_OPTIONS = [
  body('biped', 'Bípedo', ['ears', 'horns', 'antennae', 'wings']),
  body('quadruped', 'Cuadrúpedo', ['ears', 'horns', 'wings', 'tail']),
  body('serpentine', 'Serpentino', ['horns', 'antennae', 'crest', 'wings']),
  body('radial', 'Radial', ['horns', 'antennae', 'wings']),
  body('ethereal', 'Etéreo', ['horns', 'antennae', 'wings']),
  body('amorphous', 'Amorfo', ['ears', 'horns', 'antennae', 'wings']),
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
  parts: { body: 'biped', variant: 'none' },
  colors: { main: null },
  traits: { intelligence: 3, sociability: 3, strength: 3 },
}
