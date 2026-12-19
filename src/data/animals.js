// Animales predefinidos del ecosistema (no inteligentes).
// Usan las mismas piezas que el editor de criatura.

export const PREDEFINED_ANIMALS = [
  {
    id: 'hopper',
    name: 'Brincón',
    role: 'Presa',
    diet: 'Herbívoro',
    description: 'Pequeño y saltarín. Come hierba y huye de los depredadores.',
    parts: { ears: 'long', eyes: 'dots', mouth: 'cat', tail: 'puff' },
    colors: { main: '#c8a27c', second: '#fbfaf7' },
    scale: 0.7,
  },
  {
    id: 'fang',
    name: 'Colmillo',
    role: 'Depredador',
    diet: 'Carnívoro',
    description: 'Caza a los Brincones. Mejor no acercarse a su cueva.',
    parts: { ears: 'pointy', eyes: 'big', mouth: 'open', tail: 'long' },
    colors: { main: '#d5d5dc', second: '#a0a0b0' },
    scale: 0.9,
  },
  {
    id: 'fluff',
    name: 'Pelusa',
    role: 'Animal de compañía',
    diet: 'Omnívoro',
    description: 'Tranquilo y cariñoso. Le gusta vivir cerca de las aldeas.',
    parts: { ears: 'round', eyes: 'happy', mouth: 'smile', tail: 'fluffy' },
    colors: { main: '#ffe680', second: '#ffcc99' },
    scale: 0.65,
  },
]
