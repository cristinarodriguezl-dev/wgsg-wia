// Piezas del editor de criatura, dibujadas como código SVG.
// Cada opción recibe los colores ya calculados y devuelve un trozo de SVG.
// Lienzo de 120 x 120; el cuerpo es un círculo con centro (60, 70) y radio 32.

export const PART_SLOTS = [
  {
    key: 'ears',
    label: 'Orejas',
    options: [
      {
        id: 'round',
        label: 'Redondas',
        draw: (c) => `
          <circle cx="36" cy="44" r="12" fill="${c.main}" stroke="${c.outline}" stroke-width="3"/>
          <circle cx="84" cy="44" r="12" fill="${c.main}" stroke="${c.outline}" stroke-width="3"/>
          <circle cx="36" cy="44" r="6" fill="${c.second}"/>
          <circle cx="84" cy="44" r="6" fill="${c.second}"/>`,
      },
      {
        id: 'pointy',
        label: 'Puntiagudas',
        draw: (c) => `
          <path d="M30 56 L34 24 L52 44 Z" fill="${c.main}" stroke="${c.outline}" stroke-width="3" stroke-linejoin="round"/>
          <path d="M90 56 L86 24 L68 44 Z" fill="${c.main}" stroke="${c.outline}" stroke-width="3" stroke-linejoin="round"/>
          <path d="M36 48 L37 34 L46 44 Z" fill="${c.second}"/>
          <path d="M84 48 L83 34 L74 44 Z" fill="${c.second}"/>`,
      },
      {
        id: 'long',
        label: 'Largas',
        draw: (c) => `
          <ellipse cx="46" cy="28" rx="8" ry="22" fill="${c.main}" stroke="${c.outline}" stroke-width="3"/>
          <ellipse cx="74" cy="28" rx="8" ry="22" fill="${c.main}" stroke="${c.outline}" stroke-width="3"/>
          <ellipse cx="46" cy="28" rx="4" ry="15" fill="${c.second}"/>
          <ellipse cx="74" cy="28" rx="4" ry="15" fill="${c.second}"/>`,
      },
    ],
  },
  {
    key: 'eyes',
    label: 'Ojos',
    options: [
      {
        id: 'dots',
        label: 'Redondos',
        draw: (c) => `
          <circle cx="49" cy="66" r="4.5" fill="${c.ink}"/>
          <circle cx="71" cy="66" r="4.5" fill="${c.ink}"/>`,
      },
      {
        id: 'happy',
        label: 'Alegres',
        draw: (c) => `
          <path d="M43 68 Q49 60 55 68" fill="none" stroke="${c.ink}" stroke-width="3" stroke-linecap="round"/>
          <path d="M65 68 Q71 60 77 68" fill="none" stroke="${c.ink}" stroke-width="3" stroke-linecap="round"/>`,
      },
      {
        id: 'big',
        label: 'Grandes',
        draw: (c) => `
          <circle cx="48" cy="65" r="8" fill="${c.ink}"/>
          <circle cx="72" cy="65" r="8" fill="${c.ink}"/>
          <circle cx="51" cy="62" r="3" fill="#ffffff"/>
          <circle cx="75" cy="62" r="3" fill="#ffffff"/>`,
      },
    ],
  },
  {
    key: 'mouth',
    label: 'Boca',
    options: [
      {
        id: 'smile',
        label: 'Sonrisa',
        draw: (c) => `
          <path d="M53 78 Q60 85 67 78" fill="none" stroke="${c.ink}" stroke-width="3" stroke-linecap="round"/>`,
      },
      {
        id: 'cat',
        label: 'Gatuna',
        draw: (c) => `
          <path d="M52 78 Q56 83 60 78 Q64 83 68 78" fill="none" stroke="${c.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
      },
      {
        id: 'open',
        label: 'Abierta',
        draw: (c) => `
          <path d="M53 77 Q60 90 67 77 Z" fill="${c.ink}" stroke="${c.ink}" stroke-width="2" stroke-linejoin="round"/>
          <path d="M56 83 Q60 87 64 83" fill="#ff8fa3"/>`,
      },
    ],
  },
  {
    key: 'tail',
    label: 'Cola',
    options: [
      {
        id: 'puff',
        label: 'Pompón',
        draw: (c) => `
          <circle cx="94" cy="86" r="10" fill="${c.second}" stroke="${c.outline}" stroke-width="3"/>`,
      },
      {
        id: 'long',
        label: 'Larga',
        draw: (c) => `
          <path d="M84 88 Q112 92 108 64" fill="none" stroke="${c.outline}" stroke-width="11" stroke-linecap="round"/>
          <path d="M84 88 Q112 92 108 64" fill="none" stroke="${c.main}" stroke-width="6" stroke-linecap="round"/>`,
      },
      {
        id: 'fluffy',
        label: 'Esponjosa',
        draw: (c) => `
          <ellipse cx="98" cy="72" rx="14" ry="20" transform="rotate(30 98 72)" fill="${c.second}" stroke="${c.outline}" stroke-width="3"/>`,
      },
    ],
  },
]

// Colores que se pueden elegir para la criatura.
export const CREATURE_COLORS = [
  { id: 'pink', label: 'Rosa', hex: '#ffb7c5' },
  { id: 'peach', label: 'Melocotón', hex: '#ffcc99' },
  { id: 'yellow', label: 'Amarillo', hex: '#ffe680' },
  { id: 'mint', label: 'Menta', hex: '#a8e6cf' },
  { id: 'blue', label: 'Azul', hex: '#a0d8ef' },
  { id: 'lilac', label: 'Lila', hex: '#c9b6f2' },
  { id: 'grey', label: 'Gris', hex: '#d5d5dc' },
  { id: 'brown', label: 'Marrón', hex: '#c8a27c' },
  { id: 'white', label: 'Blanco', hex: '#fbfaf7' },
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
  parts: { ears: 'round', eyes: 'dots', mouth: 'smile', tail: 'puff' },
  colors: { main: '#ffb7c5', second: '#fbfaf7' },
  traits: { intelligence: 3, sociability: 3, strength: 3 },
}
