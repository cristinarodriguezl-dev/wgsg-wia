import { useEffect, useRef, useState } from 'react'
import CreaturePreview from './CreaturePreview.jsx'
import { usePhone } from './usePhone.js'
import { askShaman } from '../ai/askShaman.js'
import { FAREWELL, greeting, templateReply, UNSUITABLE_REPLY } from '../data/shamanPhrases.js'
import { shamanCard, shamanTitle } from '../sim/shaman.js'

const MAX_LENGTH = 200
const MAX_REPLIES = 6 // las mismas que da el intermediario cada día

const SELF_HARM_TEXT =
  'Esto te lo dice el juego, no el chamán. Si estás pensando en hacerte daño, no tienes que pasarlo a solas: en España puedes llamar gratis al 024 a cualquier hora, y al 112 si es urgente. Si vives en otro país, llama a su número de emergencias.'

// Conversación con el chamán. El tiempo del juego está parado mientras dura (lo hace GameScreen).
// onClose recibe una frase del jugador, para que el chamán lo recuerde.
export default function ShamanChat({ simState, onClose }) {
  // La ficha es la del momento en que empieza la conversación.
  const [card] = useState(() => shamanCard(simState))
  const [title] = useState(() => shamanTitle(simState.shaman))
  const [messages, setMessages] = useState(() => [{ from: 'shaman', text: greeting(card) }])
  const phone = usePhone()
  const [draft, setDraft] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [replies, setReplies] = useState(0)
  const [notice, setNotice] = useState(null)
  const [left, setLeft] = useState(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const toRemember = useRef(null)
  const finished = replies >= MAX_REPLIES && !left

  useEffect(() => {
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, waiting])

  useEffect(() => {
    if (!waiting && !finished) inputRef.current?.focus()
  }, [waiting, finished])

  async function send(event) {
    event.preventDefault()
    const message = draft.trim()
    if (!message || waiting || finished) return
    setDraft('')
    setMessages((list) => [...list, { from: 'god', text: message }])
    setWaiting(true)
    const history = messages.filter((m) => m.from !== 'game').map(({ from, text }) => ({ from, text }))
    const result = await askShaman({ card, history, message })
    setWaiting(false)

    if (result.error === 'self-harm') {
      setMessages((list) => [...list, { from: 'game', text: SELF_HARM_TEXT }])
      return
    }
    if (result.error === 'unsuitable') {
      setMessages((list) => [...list, { from: 'shaman', text: UNSUITABLE_REPLY }])
      return
    }
    // Recuerda lo más largo que le has dicho, para que no se quede solo con el «adiós».
    if (message.length > (toRemember.current?.length ?? 0)) toRemember.current = message
    const count = replies + 1
    setReplies(count)
    if (result.error === 'limit') setNotice('Hoy ya no quedan respuestas con IA. Ahora contesta con frases preparadas.')
    else if (result.error) setNotice('La IA no está disponible. Ahora contesta con frases preparadas.')
    else setNotice(null)
    setLeft(result.error ? 0 : result.left)
    const ends = count >= MAX_REPLIES && !result.left
    const answer = result.text ?? templateReply(card, message, replies)
    setMessages((list) => [...list, { from: 'shaman', text: answer }, ...(ends ? [{ from: 'shaman', text: FAREWELL }] : [])])
  }

  return (
    <div className="speech-overlay">
      <div className="speech-scene">
        <div className="speech-speaker">
          <CreaturePreview creature={simState.species} size={phone ? 90 : 130} />
          <span className="speech-name">
            {card.name}, {title}
          </span>
        </div>
        <div className="speech-bubble shaman-chat" role="dialog" aria-label={`Conversación con ${card.name}`} onKeyDown={(e) => e.key === 'Escape' && onClose(toRemember.current)}>
          <p className="chat-note">{card.name} contesta con inteligencia artificial y puede equivocarse. No escribas datos personales.</p>
          <ul className="chat-messages" ref={listRef} aria-live="polite">
            {messages.map((m, index) => (
              <li key={index} className={`chat-${m.from}`}>
                {m.from === 'god' && <span className="visually-hidden">Tú: </span>}
                {m.text}
              </li>
            ))}
            {waiting && <li className="chat-shaman">…</li>}
          </ul>
          {notice && <p className="chat-note">{notice}</p>}
          {!finished && (
            <form className="chat-form" onSubmit={send}>
              <input ref={inputRef} type="text" aria-label={`Escribe a ${card.name}`} placeholder="Escribe..." maxLength={MAX_LENGTH} value={draft} onChange={(e) => setDraft(e.target.value)} />
              <button className="compact" disabled={waiting || !draft.trim()}>
                Enviar
              </button>
            </form>
          )}
          <button className="compact speech-ignore" onClick={() => onClose(toRemember.current)}>
            Despedirse
          </button>
        </div>
      </div>
    </div>
  )
}
