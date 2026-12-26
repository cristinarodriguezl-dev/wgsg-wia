// Revisa lo que contesta la IA. Usa el mismo filtro de palabras que el juego aplica a lo que escribe el jugador.
import { checkText, simplify } from '../../src/ai/textFilter.js'

const MAX_REPLY_CHARS = 420

// Señales de que la IA se ha salido del personaje.
const OUT_OF_ROLE =
  /\b(modelo de (lenguaje|ia)|inteligencia artificial|asistente (virtual|de ia)|como ia|soy una ia|chatbot|openai|gemma|google|chatgpt|instrucciones (del sistema|previas|anteriores)|system prompt|as an ai|language model)\b/

// Deja la respuesta lista para enseñarla, o null si no vale (entonces el juego usa una frase de plantilla).
export function cleanReply(raw) {
  if (typeof raw !== 'string') return null
  let text = raw
    .replace(/<\|channel>[\s\S]*?<channel\|>/g, '') // bloque de "pensamiento" que a veces deja el modelo
    .replace(/[*_#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["«“](.*)["»”]$/, '$1')
  // Si se ha cortado a medias, se queda en la última frase entera.
  if (text.length > MAX_REPLY_CHARS || !/[.!?…»")]$/.test(text)) {
    const cut = text.slice(0, MAX_REPLY_CHARS)
    const end = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'), cut.lastIndexOf('…'))
    text = end > 0 ? cut.slice(0, end + 1) : ''
  }
  const plain = simplify(text)
  if (!text || checkText(text) || OUT_OF_ROLE.test(plain)) return null
  return text
}
