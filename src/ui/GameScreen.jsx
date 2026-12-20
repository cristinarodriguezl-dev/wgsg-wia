import { useState } from 'react'
import WorldView from './WorldView.jsx'
import SettlementView from './SettlementView.jsx'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'
import { STAGES } from '../sim/simulation.js'
import { actionsFor, pendingView, speciesBond } from '../sim/god.js'

const stageName = (id) => STAGES.find((s) => s.id === id)?.name ?? ''

function fertilityText(fertility) {
  if (fertility > 0.6) return 'Tierra muy fértil'
  if (fertility > 0.4) return 'Tierra fértil'
  if (fertility > 0.2) return 'Tierra pobre'
  return 'Tierra casi yerma'
}

// Lo que está pasando en el asentamiento por los milagros o lo que les pediste.
const EFFECT_TEXT = {
  rain: 'Lloviendo',
  sun: 'Días de sol',
  flood: 'Inundación',
  drought: 'Sequía',
  build: 'Construyendo tu templo',
  worship: 'Adorándote más',
  noHunt: 'Sin cazar',
  safe: 'Sin salir de casa',
  noSplit: 'Nadie se marcha',
  idols: 'Rezan a otros dioses',
}

// Barras de fe, amor y miedo. El cansancio no se enseña: se nota en cómo responden.
function BondMeters({ values }) {
  const rows = [
    ['Fe', values.faith, 'faith'],
    ['Amor', values.love, 'love'],
    ['Miedo', values.fear, 'fear'],
  ]
  return (
    <div className="bond-meters">
      {rows.map(([label, value, kind]) => (
        <div className="bond-row" key={kind}>
          <span>{label}</span>
          <div className="bond-bar">
            <div className={`bond-fill bond-${kind}`} style={{ width: `${Math.round(value)}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function GameScreen({ world, simState, status, onSave, onMenu, onAction, welcome, onCloseWelcome }) {
  const [selectedId, setSelectedId] = useState(null)
  // Cuando pides a un asentamiento que se mude, eliges el destino en el planeta.
  const [movingId, setMovingId] = useState(null)
  const settlements = simState?.settlements ?? []
  const selected = settlements.find((s) => s.id === selectedId)
  const moving = settlements.find((s) => s.id === movingId)
  // Si el asentamiento que se estaba mirando desaparece, se vuelve al planeta.
  const viewing = selected && !moving ? selected.id : null
  const bond = simState ? speciesBond(simState) : null
  const pending = simState ? pendingView(simState) : null
  const godName = simState?.god?.name
  const asking = pending && !pending.ignored ? pending : null

  // Cuando alguien de tu pueblo quiere hablarte, la ventana va a su asentamiento.
  const askingFrom = asking?.settlementId ?? null
  const [lastAskingFrom, setLastAskingFrom] = useState(null)
  if (askingFrom !== lastAskingFrom) {
    setLastAskingFrom(askingFrom)
    if (askingFrom !== null) {
      setMovingId(null)
      setSelectedId(askingFrom)
    }
  }

  function act(action) {
    onAction({ ...action, settlementId: selected.id })
  }

  function pickDestination(x, y) {
    onAction({ type: 'command', command: 'move', settlementId: moving.id, x, y })
    setMovingId(null)
  }

  function settlementPanel() {
    const actions = actionsFor(simState, selected)
    const effects = Object.keys(selected.effects).filter((k) => EFFECT_TEXT[k])
    return (
      <>
        <h2 className="settlement-title">{selected.name}</h2>
        <p className="hint">
          {stageName(selected.stage)} · fundado el día {selected.foundedDay}
        </p>
        <dl className="settlement-stats">
          <dt>Habitantes</dt>
          <dd>{selected.population}</dd>
          <dt>Comida guardada</dt>
          <dd>{Math.floor(selected.food / Math.max(1, selected.population))} días</dd>
          <dt>Terreno</dt>
          <dd>{fertilityText(selected.fertility)}</dd>
        </dl>
        {effects.length > 0 && <p className="hint effects">{effects.map((k) => EFFECT_TEXT[k]).join(' · ')}</p>}

        {selected.knowsGod ? (
          <BondMeters values={selected} />
        ) : (
          <p className="hint">Aquí no te conocen. Puedes hablarles o mostrarles un milagro, pero quizá no te crean.</p>
        )}

        <h3>Milagros</h3>
        <div className="action-grid three">
          {actions.miracles.map((m) => (
            <button key={m.id} className="compact" disabled={Boolean(asking)} onClick={() => act({ type: 'miracle', miracle: m.id })}>
              {m.label}
            </button>
          ))}
        </div>

        {actions.reveal ? (
          <button className="compact" disabled={Boolean(asking)} onClick={() => act({ type: 'reveal' })}>
            Hablarles
          </button>
        ) : (
          <>
            <h3>Pedirles</h3>
            <div className="action-grid">
              {actions.commands.map((c) => (
                <button
                  key={c.id}
                  className="compact"
                  disabled={!c.enabled || Boolean(asking)}
                  title={c.reason ?? ''}
                  onClick={() => (c.id === 'move' ? setMovingId(selected.id) : act({ type: 'command', command: c.id }))}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="margin-spacer" />
        <button onClick={() => setSelectedId(null)}>Volver al planeta</button>
      </>
    )
  }

  function planetPanel() {
    return (
      <>
        <div className="species-card">
          <CreaturePreview creature={world.species} size={72} />
          <div>
            <h2>{world.species.name}</h2>
            <p className="hint">Población: {simState?.population ?? '...'}</p>
            {godName && <p className="hint">Te llaman {godName}</p>}
          </div>
        </div>

        {bond ? (
          <BondMeters values={bond} />
        ) : (
          <p className="hint">Nadie te conoce todavía. Entra en un asentamiento para revelarte.</p>
        )}

        <h3>Asentamientos</h3>
        <ul className="settlement-list">
          {settlements.map((s) => (
            <li key={s.id}>
              <button className="link-button" onClick={() => setSelectedId(s.id)}>
                <span>
                  {s.name}
                  {s.knowsGod && <span className="believer-mark" title="Te conocen"> ✦</span>}
                </span>
                <span className="hint">
                  {stageName(s.stage)} · {s.population}
                </span>
              </button>
            </li>
          ))}
          {simState?.extinct && <li className="hint">Ya no queda nadie.</li>}
        </ul>

        <h3>Animales del planeta</h3>
        <ul className="animal-list">
          {world.animals.map((animal) => (
            <li key={animal.id}>
              <CreaturePreview creature={animal} size={36} />
              <div>
                <strong>
                  <span className="zone-dot" style={{ background: animal.zoneColor }} />
                  {animal.name}
                </strong>
                <span className="hint">
                  {animal.role} · {animal.diet}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </>
    )
  }

  function movePanel() {
    return (
      <>
        <h2 className="settlement-title">{moving.name}</h2>
        <p className="hint">Elige en el planeta adónde quieres que se muden. Tiene que ser tierra firme y no muy lejos.</p>
        <div className="margin-spacer" />
        <button onClick={() => setMovingId(null)}>Cancelar</button>
      </>
    )
  }

  return (
    <WindowLayout
      className="game-layout"
      left={moving ? movePanel() : viewing ? settlementPanel() : planetPanel()}
      right={
        <>
          <div className="button-row">
            <button onClick={onSave} disabled={!simState}>
              Guardar
            </button>
            <button onClick={onMenu}>Menú</button>
          </div>
          <p className="status">{status}</p>
          {pending?.ignored && (
            <div className="pending-card">
              <p className="hint">{pending.settlementName}</p>
              <p>{pending.text}</p>
              {pending.kind === 'request' && <p className="hint">Siguen esperando tu respuesta.</p>}
              <div className="pending-options">
                {pending.options.map((label, index) => (
                  <button key={label} className="compact" onClick={() => onAction({ type: 'answer', option: index })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <h3>Crónica</h3>
          <ul className="event-log">
            {(simState?.events ?? []).map((event, index) => (
              <li key={`${event.day}-${index}`}>
                <span className="event-day">Día {event.day}</span> {event.text}
              </li>
            ))}
          </ul>
          <p className="hint">Día {simState?.day ?? '...'}</p>
        </>
      }
    >
      {viewing ? (
        <SettlementView world={world} simState={simState} settlementId={viewing} />
      ) : (
        <WorldView
          world={world}
          simState={simState}
          onSelectSettlement={(id) => !moving && setSelectedId(id)}
          onPickPoint={moving ? pickDestination : null}
        />
      )}
      {asking && !welcome && (
        <div className="speech-overlay">
          <div className="speech-scene">
            <div className="speech-speaker">
              <CreaturePreview creature={world.species} size={130} />
              <span className="speech-name">Desde {asking.settlementName}</span>
            </div>
            <div className="speech-bubble">
              <p>{asking.text}</p>
              <div className="pending-options">
                {asking.options.map((label, index) => (
                  <button key={label} className="compact" onClick={() => onAction({ type: 'answer', option: index })}>
                    {label}
                  </button>
                ))}
              </div>
              <button className="compact speech-ignore" onClick={() => onAction({ type: 'ignore' })}>
                Ignorar por ahora
              </button>
            </div>
          </div>
        </div>
      )}
      {welcome && (
        <div className="welcome-overlay">
          <div className="welcome-card">
            <h2>{welcome.message}</h2>
            <p className="hint">
              Has estado fuera {welcome.days} {welcome.days === 1 ? 'día' : 'días'}. Población: {welcome.population[0]} → {welcome.population[1]}. Asentamientos:{' '}
              {welcome.settlements[0]} → {welcome.settlements[1]}.
            </p>
            {welcome.events.length > 0 && (
              <ul className="event-log">
                {welcome.events.map((event, index) => (
                  <li key={index}>
                    <span className="event-day">Día {event.day}</span> {event.text}
                  </li>
                ))}
              </ul>
            )}
            <button className="primary" onClick={onCloseWelcome}>
              Seguir
            </button>
          </div>
        </div>
      )}
    </WindowLayout>
  )
}
