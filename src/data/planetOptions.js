// Las 3 barras del editor de planeta y lo que significa cada valor.
// "low" y "high" marcan dónde cambia el texto de consecuencias.

export const PLANET_SLIDERS = [
  {
    key: 'water',
    label: 'Agua',
    min: 10, // con menos agua no podría vivir nada ni llovería
    max: 100,
    unit: '%',
    low: 34,
    high: 66,
    effects: {
      low: 'Poca agua: habrá sequías y te pedirán lluvia a menudo.',
      mid: 'Agua y tierra equilibradas.',
      high: 'Mucha agua: poca tierra para aldeas y cultivos.',
    },
  },
  {
    key: 'temperature',
    label: 'Temperatura media',
    min: -10,
    max: 40,
    unit: ' °C',
    low: 5,
    high: 26,
    effects: {
      low: 'Planeta frío: nieve y pocas plantas resisten.',
      mid: 'Clima templado: casi todo puede vivir.',
      high: 'Planeta caluroso: desiertos y calor.',
    },
  },
  {
    key: 'vegetation',
    label: 'Vegetación',
    min: 0,
    max: 100,
    unit: '%',
    low: 34,
    high: 66,
    effects: {
      low: 'Poca vegetación: poca comida para los herbívoros.',
      mid: 'Vegetación suficiente para alimentar a todos.',
      high: 'Bosques por todas partes: mucha comida.',
    },
  },
]

export const DEFAULT_PLANET = {
  water: 50,
  temperature: 15, // °C, parecida a la de la Tierra
  vegetation: 50,
  // Semilla del terreno: el mismo número da siempre los mismos continentes.
  seed: 1,
}

export function getSliderEffect(slider, value) {
  if (value < slider.low) return slider.effects.low
  if (value > slider.high) return slider.effects.high
  return slider.effects.mid
}

// Temperatura pasada a una escala de 0 (lo más frío permitido) a 1 (lo más caluroso).
export function temperatureLevel(celsius) {
  const slider = PLANET_SLIDERS[1]
  return Math.max(0, Math.min(1, (celsius - slider.min) / (slider.max - slider.min)))
}
