// Lo que dice el chamán cuando no puede contestar la IA (sin conexión, sin cupo o respuesta no adecuada).

const GREETINGS = {
  love: (c) => `${c.godName ?? 'Mi dios'}, qué alegría oírte. El fuego ardía hoy de otra manera y pensé que vendrías.`,
  fear: (c) => `${c.godName ?? 'Mi dios'}... Te escucho. ¿Hemos hecho algo mal?`,
  doubt: () => 'Oigo una voz. Si de verdad eres tú, habla: te escucho.',
  calm: (c) => `Te escucho, ${c.godName ?? 'mi dios'}. En ${c.settlement} todos duermen y podemos hablar.`,
}

const moodOf = (c) => (c.fear >= 50 && c.fear > c.love ? 'fear' : c.love >= 50 ? 'love' : c.faith < 25 ? 'doubt' : 'calm')

export const greeting = (card) => GREETINGS[moodOf(card)](card)

const BY_MOOD = {
  love: ['Tus palabras me calientan más que la hoguera. Se las contaré a los míos.', 'Siempre que hablas, los pequeños duermen mejor.', 'Guardaré eso que dices donde guardo las cosas buenas.'],
  fear: ['Lo que tú digas. Se lo diré a todos esta misma noche.', 'No te enfades con nosotros. Hacemos lo que podemos.', 'Bajo la cabeza y te escucho.'],
  doubt: ['Quiero creerte, pero algunos dirán que ha sido el viento.', 'Si eres quien dices, danos tiempo para conocerte.', 'Lo pensaré junto al fuego.'],
  calm: ['Lo pensaré junto al fuego.', 'Mi gente querrá saber qué has dicho. Buscaré las palabras.', 'Hay cosas que solo entiendo cuando amanece. Esta es una de ellas.'],
}

// Si preguntan por la comida o por el tiempo, contesta con lo que pasa de verdad en su asentamiento.
const TOPICS = [
  { words: /comida|comer|hambre|cosecha|caza/i, say: (c) => (c.foodDays < 2 ? 'Apenas queda comida. Los míos se acuestan con hambre.' : `Tenemos comida guardada para ${c.foodDays} días.`) },
  { words: /lluvia|llover|llueve|sequ[ií]a|agua|sol\b|tiempo/i, say: (c) => c.now.find((n) => /Llueve|sol|inundación|sequía/.test(n))?.replace(/^/, 'Míralo tú: ').replace(/: (.)/, (_, l) => `: ${l.toLowerCase()}`) ?? 'El cielo está tranquilo estos días.' },
  { words: /recuerd|memoria|pasado|antes|abuel/i, say: (c) => (c.memories[0] ? `No se me olvida. ${c.memories[0]}` : 'Aún tengo pocos recuerdos tuyos. Espero tener más.') },
  { words: /cu[aá]ntos|habitantes|gente|pueblo/i, say: (c) => `En ${c.settlement} somos ${c.population}.` },
]

// "turn" hace que no se repita la misma frase dos veces seguidas.
export function templateReply(card, message, turn) {
  const topic = TOPICS.find((t) => t.words.test(message))
  if (topic) return topic.say(card)
  const list = BY_MOOD[moodOf(card)]
  return list[turn % list.length]
}

export const UNSUITABLE_REPLY = 'De eso no hablo junto al fuego. Cuéntame otra cosa.'
export const FAREWELL = 'La hoguera se apaga y debo dormir. Vuelve mañana.'
