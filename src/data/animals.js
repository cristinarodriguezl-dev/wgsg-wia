// Animales predefinidos del ecosistema (no inteligentes).
// Cada uno tiene su propia imagen (image); parts y colors quedan por si falta la imagen.

export const PREDEFINED_ANIMALS = [
  {
    id: 'moss-deer',
    image: '/creatures/animals/moss-deer.png',
    name: 'Ciervo de musgo',
    role: 'Presa',
    // Color de los puntitos de su zona en el mapa.
    zoneColor: '#f2d16b',
    diet: 'Herbívoro',
    description: 'Pasta en manadas y huye al menor ruido.',
    parts: { body: 'quadruped', head: 'none', tail: 'none', wings: 'none' },
    colors: { main: '#c9973f', second: null },
  },
  {
    id: 'stalker',
    image: '/creatures/animals/stalker.png',
    name: 'Acechador',
    role: 'Depredador',
    zoneColor: '#e0553d',
    diet: 'Carnívoro',
    description: 'Caza de noche. Mejor no acercarse a su territorio.',
    parts: { body: 'serpentine', head: 'none', tail: 'none', wings: 'none' },
    colors: { main: '#8a919b', second: null },
  },
  {
    id: 'lantern',
    image: '/creatures/animals/lantern.png',
    name: 'Farolillo',
    role: 'Animal de compañía',
    zoneColor: '#6fd6e8',
    diet: 'Omnívoro',
    description: 'Flota cerca de las aldeas y brilla un poco al anochecer.',
    parts: { body: 'radial', head: 'none', tail: 'none', wings: 'none' },
    colors: { main: '#4f9a96', second: null },
  },
]
