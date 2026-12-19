import { useState } from 'react'
import WorldView from './WorldView.jsx'
import SettlementView from './SettlementView.jsx'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'
import { STAGES } from '../sim/simulation.js'

const stageName = (id) => STAGES.find((s) => s.id === id)?.name ?? ''

function fertilityText(fertility) {
  if (fertility > 0.6) return 'Tierra muy fértil'
  if (fertility > 0.4) return 'Tierra fértil'
  if (fertility > 0.2) return 'Tierra pobre'
  return 'Tierra casi yerma'
}

export default function GameScreen({ world, simState, status, onSave, onMenu }) {
  const [selectedId, setSelectedId] = useState(null)
  const settlements = simState?.settlements ?? []
  const selected = settlements.find((s) => s.id === selectedId)
  // Si el asentamiento que se estaba mirando desaparece, se vuelve al planeta.
  const viewing = selected ? selected.id : null

  return (
    <WindowLayout
      className="game-layout"
      left={
        viewing ? (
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
            <div className="margin-spacer" />
            <button onClick={() => setSelectedId(null)}>Volver al planeta</button>
          </>
        ) : (
          <>
            <div className="species-card">
              <CreaturePreview creature={world.species} size={84} />
              <div>
                <h2>{world.species.name}</h2>
                <p className="hint">Población: {simState?.population ?? '...'}</p>
              </div>
            </div>

            <h3>Asentamientos</h3>
            <ul className="settlement-list">
              {settlements.map((s) => (
                <li key={s.id}>
                  <button className="link-button" onClick={() => setSelectedId(s.id)}>
                    <span>{s.name}</span>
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
                  <CreaturePreview creature={animal} size={44} />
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
      right={
        <>
          <button onClick={onSave} disabled={!simState}>
            Guardar
          </button>
          <button onClick={onMenu}>Menú</button>
          <p className="status">{status}</p>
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
        <WorldView world={world} simState={simState} onSelectSettlement={setSelectedId} />
      )}
    </WindowLayout>
  )
}
