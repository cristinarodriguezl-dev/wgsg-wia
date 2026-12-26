// Pregunta al chamán a través del intermediario (carpeta shaman-server). La IA nunca se llama desde aquí directamente.
import { auth } from '../account/firebase.js'
import { checkText } from './textFilter.js'

const SERVER = import.meta.env.VITE_SHAMAN_SERVER
const TIMEOUT_MS = 20_000

// Devuelve { text, left } si contesta la IA, o { error } con el motivo:
// 'limit' (ya no quedan respuestas hoy), 'unsuitable', 'self-harm' u 'offline' (cualquier otro fallo).
export async function askShaman({ card, history, message }) {
  // Se mira también aquí para que funcione aunque el intermediario no conteste.
  const problem = checkText(message)
  if (problem) return { error: problem }
  if (!SERVER || !auth?.currentUser) return { error: 'offline' }
  try {
    const token = await auth.currentUser.getIdToken()
    const response = await fetch(`${SERVER}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ card, history, message }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const data = await response.json()
    if (response.ok) return data
    return { error: ['limit', 'unsuitable', 'self-harm'].includes(data.error) ? data.error : 'offline' }
  } catch {
    return { error: 'offline' }
  }
}
