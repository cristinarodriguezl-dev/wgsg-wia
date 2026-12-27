// Intermediario entre el juego y la IA de Cloudflare. Hace falta porque el navegador no puede llamar a la IA directamente:
// cualquiera podría gastar el cupo. Aquí se comprueba la cuenta, el límite diario y que los textos sean adecuados.
import { playerFrom, isAdmin } from './account.js'
import { refundReply, spendReply } from './usage.js'
import { checkText } from '../../src/ai/textFilter.js'
import { cleanReply } from './filter.js'
import { readRequest, buildMessages } from './prompt.js'

const MODEL = '@cf/google/gemma-4-26b-a4b-it'
const DAILY_REPLIES = 6
const ADMIN_DAILY_REPLIES = 60 // para probar
const MAX_BODY_BYTES = 12_000

// El permiso lo da la cuenta del jugador, no la dirección web desde la que se llama.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
}

const reply = (body, status = 200) => Response.json(body, { status, headers: CORS })

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/chat') return reply({ error: 'not-found' }, 404)

    const token = request.headers.get('Authorization')?.replace(/^Bearer /, '')
    const uid = await playerFrom(token, env.FIREBASE_PROJECT)
    if (!uid) return reply({ error: 'account' }, 401)

    const body = await readJson(request)
    const data = readRequest(body)
    if (!data) return reply({ error: 'bad-request' }, 400)

    // Lo que no es adecuado ni llega a la IA ni gasta respuestas.
    const problem = checkText(data.message)
    if (problem) return reply({ error: problem }, 422)

    const limit = (await isAdmin(uid, token, env.FIREBASE_PROJECT)) ? ADMIN_DAILY_REPLIES : DAILY_REPLIES
    const left = await spendReply(env.DB, uid, limit, ctx)
    if (left === null) return reply({ error: 'limit' }, 429)

    const text = await askShaman(env.AI, data)
    if (!text) {
      await refundReply(env.DB, uid)
      return reply({ error: 'ai' }, 503)
    }
    return reply({ text, left })
  },
}

// El cuerpo se lee por trozos para cortar si es demasiado grande.
async function readJson(request) {
  if (!request.body) return null
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  for await (const chunk of request.body) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) return null
    text += decoder.decode(chunk, { stream: true })
  }
  try {
    return JSON.parse(text + decoder.decode())
  } catch {
    return null
  }
}

// Devuelve la respuesta ya revisada, o null si la IA falla, no queda cupo o lo que dice no es adecuado.
async function askShaman(ai, data) {
  try {
    const result = await ai.run(MODEL, {
      messages: buildMessages(data),
      max_completion_tokens: 160,
      temperature: 0.8,
      chat_template_kwargs: { enable_thinking: false },
    })
    return cleanReply(result.choices?.[0]?.message?.content ?? result.response)
  } catch (error) {
    // Sin el texto del jugador: en los registros solo queda el fallo.
    console.error(JSON.stringify({ message: 'ai failed', error: String(error?.message ?? error) }))
    return null
  }
}
