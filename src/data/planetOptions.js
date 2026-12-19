// Las 3 barras del editor de planeta y lo que significa cada valor.

export const PLANET_SLIDERS = [
  {
    key: 'water',
    label: 'Agua',
    effects: {
      low: 'Poca agua: habrá sequías y te pedirán lluvia a menudo.',
      mid: 'Agua y tierra equilibradas.',
      high: 'Mucha agua: poca tierra para aldeas y cultivos.',
    },
  },
  {
    key: 'temperature',
    label: 'Temperatura',
    effects: {
      low: 'Planeta frío: nieve y pocas plantas resisten.',
      mid: 'Clima templado: casi todo puede vivir.',
      high: 'Planeta caluroso: desiertos y calor.',
    },
  },
  {
    key: 'vegetation',
    label: 'Vegetación',
    effects: {
      low: 'Poca vegetación: poca comida para los herbívoros.',
      mid: 'Vegetación suficiente para alimentar a todos.',
      high: 'Bosques por todas partes: mucha comida.',
    },
  },
]

export const DEFAULT_PLANET = {
  water: 50,
  temperature: 50,
  vegetation: 50,
  // Semilla del terreno: el mismo número da siempre los mismos continentes.
  seed: 1,
}

export function getSliderEffect(slider, value) {
  if (value < 34) return slider.effects.low
  if (value > 66) return slider.effects.high
  return slider.effects.mid
}
