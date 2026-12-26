import { useState } from 'react'
import { talksFor } from '../sim/god.js'

const SIZES = [
  { label: 'Campamento', population: 10 },
  { label: 'Aldea', population: 40 },
  { label: 'Pueblo', population: 100 },
]

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// Panel de trucos (solo cuentas de administrador). Va debajo de la ventana para ver el efecto mientras se usa.
// barsPlace: dónde están las barras de fe, amor y miedo, para decirlo en la ayuda.
// viewingId: el asentamiento que se está mirando; los trucos se aplican a ese salvo que se elija otro.
export default function CheatPanel({ simState, viewingId, onCheat, barsPlace = 'a la izquierda' }) {
  const [chosenId, setChosenId] = useState(null)
  const settlements = simState.settlements
  const target = settlements.find((s) => s.id === (viewingId ?? chosenId)) ?? settlements[0]
  const talks = target ? talksFor(simState, target) : []
  const cheat = (type, values) => onCheat({ type, settlementId: target?.id, ...values })

  function handleTalk(event) {
    const talk = talks.find((t) => `${t.kind}-${t.id}` === event.target.value)
    if (talk) cheat('talk', { kind: talk.kind, id: talk.id })
  }

  return (
    <section className="margin cheat-panel" aria-label="Trucos">
      <div className="cheat-group">
        <h3>Tiempo</h3>
        <div className="chips">
          {[1, 10, 50].map((days) => (
            <button key={days} className="compact" onClick={() => cheat('days', { days })}>
              +{plural(days, 'día', 'días')}
            </button>
          ))}
        </div>
        <span className="hint">Volver tras no jugar durante</span>
        <div className="chips">
          {[1, 7, 30].map((days) => (
            <button key={days} className="compact" onClick={() => cheat('away', { realDays: days })}>
              {plural(days, 'día real', 'días reales')}
            </button>
          ))}
        </div>
        <button className="compact" onClick={() => cheat('forget')}>
          Que nadie te conozca
        </button>
      </div>

      {target && (
        <>
          <div className="cheat-group">
            <label className="field">
              <h3>Asentamiento</h3>
              <select value={target.id} disabled={viewingId !== null} onChange={(e) => setChosenId(Number(e.target.value))}>
                {settlements.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="chips">
              {SIZES.map((size) => (
                <button key={size.label} className="compact" onClick={() => cheat('population', { population: size.population })}>
                  {size.label}
                </button>
              ))}
            </div>
            <div className="chips">
              <button className="compact" onClick={() => cheat('food', { days: 0 })}>
                Sin comida
              </button>
              <button className="compact" onClick={() => cheat('food', { days: 12 })}>
                Despensa llena
              </button>
              <button className="compact" onClick={() => cheat('temple', { temple: !target.temple })}>
                {target.temple ? 'Quitar templo' : 'Poner templo'}
              </button>
              <button className="compact" onClick={() => cheat('found')}>
                Fundar otro cerca
              </button>
            </div>
          </div>

          <div className="cheat-group">
            <label className="field">
              <h3>Que te digan algo</h3>
              <select value="" onChange={handleTalk}>
                <option value="">Elige una pregunta o petición</option>
                {talks.map((t) => (
                  <option key={t.id + t.kind} value={`${t.kind}-${t.id}`} disabled={!t.possible}>
                    {t.label}
                    {t.possible ? '' : ' (no hay animales cerca)'}
                  </option>
                ))}
              </select>
            </label>
            <label className="cheat-slider">
              <span>Cansancio</span>
              <input type="range" min="0" max="100" value={Math.round(target.fatigue)} onChange={(e) => cheat('bond', { values: { fatigue: Number(e.target.value) } })} />
              <span>{Math.round(target.fatigue)}</span>
            </label>
            <p className="hint">Fe, amor y miedo se cambian pulsando sobre sus barras, {barsPlace}.</p>
            <p className="hint">Los trucos cambian tu partida de verdad y se guardan con ella.</p>
          </div>
        </>
      )}
    </section>
  )
}
