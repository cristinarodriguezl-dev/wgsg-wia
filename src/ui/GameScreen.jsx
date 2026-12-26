import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import WorldView from './WorldView.jsx'
import SettlementView from './SettlementView.jsx'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'
import CheatPanel from './CheatPanel.jsx'
import { usePhone } from './usePhone.js'
import { STAGES } from '../sim/simulation.js'
import { actionsFor, pendingView, speciesBond } from '../sim/god.js'
import { shamanTitle } from '../sim/shaman.js'
import ShamanChat from './ShamanChat.jsx'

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
  store: 'Guardando comida',
  children: 'Buscando tener crías',
  explore: 'Exploradores fuera',
  noHunt: 'Sin cazar',
  safe: 'Sin salir de casa',
  noSplit: 'Nadie se marcha',
  idols: 'Rezan a otros dioses',
}

const TERRAIN_NAMES = { grass: 'Pradera', forest: 'Bosque', sand: 'Arena', rock: 'Roca', snow: 'Nieve', ice: 'Hielo', water: 'Agua' }

// Cuánto dura el nombre de lo que has pulsado. El último segundo se va desvaneciendo (.fading en index.css).
const NAME_MS = 3000

const SPEEDS = [
  { value: 0, label: 'Pausa', short: '❚❚' },
  { value: 1, label: 'Velocidad normal', short: '×1' },
  { value: 2, label: 'Velocidad doble', short: '×2' },
  { value: 4, label: 'Velocidad cuádruple', short: '×4' },
]

// Barras de fe, amor y miedo, con su número al lado (para no depender solo del color).
// El cansancio no se enseña: se nota en cómo responden.
// Con onChange (trucos abiertos) se cambian pulsando o arrastrando sobre ellas.
function BondMeters({ values, onChange }) {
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
          {onChange ? (
            <div className="bond-bar editable">
              <div className={`bond-fill bond-${kind}`} style={{ width: `${Math.round(value)}%` }} />
              <input type="range" min="0" max="100" aria-label={label} value={Math.round(value)} onChange={(e) => onChange({ [kind]: Number(e.target.value) })} />
            </div>
          ) : (
            <div className="bond-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
              <div className={`bond-fill bond-${kind}`} style={{ width: `${Math.round(value)}%` }} />
            </div>
          )}
          <span className="bond-value">{Math.round(value)}</span>
        </div>
      ))}
    </div>
  )
}

// Bocadillo que sale donde has pulsado, dentro de la ventana.
// Después de dibujarse mide su alto y se coloca encima del punto si cabe, si no debajo,
// sin salirse nunca de la ventana. En el móvil, el que tiene botones no cabe ahí y se abre como ficha (index.css).
function Bubble({ x, y, children, onClose, wide = false, fading = false }) {
  const ref = useRef(null)
  const width = wide ? 260 : 200
  const sheet = usePhone() && Boolean(onClose)
  useLayoutEffect(() => {
    const el = ref.current
    if (sheet) {
      el.style.left = el.style.top = ''
      return
    }
    const { clientWidth, clientHeight } = el.offsetParent
    const h = el.offsetHeight
    el.style.left = `${Math.min(clientWidth - width - 8, Math.max(8, x - width / 2))}px`
    const above = y - 18 - h
    const top = above >= 8 ? above : Math.min(clientHeight - h - 8, y + 18)
    el.style.top = `${Math.max(8, top)}px`
  })
  return (
    <div ref={ref} className={`map-bubble ${onClose ? '' : 'passive'} ${sheet ? 'sheet' : ''} ${fading ? 'fading' : ''}`} style={sheet ? undefined : { width }} role={onClose ? 'dialog' : 'status'}>
      {children}
      {onClose && (
        <button className="bubble-close" aria-label="Cerrar" onClick={onClose}>
          ×
        </button>
      )}
    </div>
  )
}

export default function GameScreen({ world, simState, status, onSave, onMenu, onAction, onTalked, onCheat, saveFailed, welcome, onCloseWelcome, speed, onSpeed, settings, onSettings }) {
  // Conversación con el chamán: con quién y a qué velocidad iba el tiempo, para volver a ponerla al terminar.
  const [talk, setTalk] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  // Cuando pides a un asentamiento que se mude, eliges el destino en el planeta.
  const [movingId, setMovingId] = useState(null)
  // Lo que se ha pulsado en la ventana (para su bocadillo) y el asentamiento bajo el ratón.
  const [tapped, setTapped] = useState(null)
  const [hovered, setHovered] = useState(null)
  const [showOptions, setShowOptions] = useState(false)
  const [showCheats, setShowCheats] = useState(false)
  // En el móvil los márgenes se abren por partes encima de la ventana: 'place', 'chronicle', 'menu' o 'cheats'. null: cerrado.
  const phone = usePhone()
  const [tab, setTab] = useState(null)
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
  // (Se hace durante el render, comparando con el valor anterior, en vez de con un efecto.)
  const askingFrom = asking?.settlementId ?? null
  const [lastAskingFrom, setLastAskingFrom] = useState(null)
  if (askingFrom !== lastAskingFrom) {
    setLastAskingFrom(askingFrom)
    if (askingFrom !== null) {
      setMovingId(null)
      setSelectedId(askingFrom)
      setTapped(null)
      setTab(null)
    }
  }

  // "at" distingue cada pulsación, para que al pulsar otra vez el nombre vuelva a empezar.
  function tap(thing) {
    setTapped(thing ? { ...thing, at: performance.now() } : null)
    if (thing?.kind === 'villager') setTab(null)
  }

  function openSettlement(id) {
    setTapped(null)
    setHovered(null)
    setSelectedId(id)
    setTab(null)
  }

  function act(action) {
    onAction({ ...action, settlementId: selected.id })
  }

  function startMoving() {
    setMovingId(selected.id)
    setTab(null)
  }

  function pickDestination(x, y) {
    onAction({ type: 'command', command: 'move', settlementId: moving.id, x, y })
    setMovingId(null)
  }

  function startTalk() {
    setTapped(null)
    setTab(null)
    setTalk({ shamanId: simState.shaman.id, speed })
    onSpeed(0)
  }

  function endTalk(words) {
    if (words) onTalked(talk.shamanId, words)
    onSpeed(talk.speed)
    setTalk(null)
  }

  // Botón para hablar con el chamán, en el planeta y en su asentamiento.
  function shamanButton() {
    const shaman = simState?.shaman
    if (!shaman || (viewing && shaman.settlementId !== viewing)) return null
    return (
      <button onClick={startTalk} disabled={Boolean(asking || talk)}>
        Hablar con {shaman.name}, {shamanTitle(shaman)}
      </button>
    )
  }

  // Texto del bocadillo según lo que se haya pulsado.
  function describe(thing) {
    const name = selected?.name
    const honor = godName ? `en honor de ${godName}` : 'en tu honor'
    switch (thing.kind) {
      case 'hut':
        return `Choza de ${name}`
      case 'well':
        return `Pozo de ${name}`
      case 'campfire':
        return `Hoguera de ${name}`
      case 'field':
        return `Campo de cultivo de ${name}`
      case 'shrine':
        return `Altar ${honor}`
      case 'temple':
        return thing.built ? `Templo ${honor}` : `Templo ${honor}, a medio construir`
      case 'animal':
        return thing.name
      case 'terrain':
        return TERRAIN_NAMES[thing.terrain] ?? ''
      case 'zone': {
        const zone = simState.zones[thing.index]
        const animal = world.animals.find((a) => a.id === zone.animalId)
        return `${animal.name} · ${Math.round(zone.population)} ejemplares`
      }
      default:
        return null
    }
  }

  // Bocadillo de un habitante: le pides algo (o te revelas si aún no te conocen).
  function villagerBubble() {
    const actions = actionsFor(simState, selected)
    const close = () => setTapped(null)
    return (
      <Bubble x={tapped.x} y={tapped.y} onClose={close} wide>
        <p className="bubble-title">Habitante de {selected.name}</p>
        {actions.reveal ? (
          <>
            <p className="bubble-text">No sabe que existes.</p>
            <button
              className="compact"
              onClick={() => {
                act({ type: 'reveal' })
                close()
              }}
            >
              Revelarte
            </button>
          </>
        ) : (
          <>
            <p className="bubble-text">¿Qué quieres pedirle?</p>
            <div className="bubble-options">
              {actions.commands.map((c) => (
                <button
                  key={c.id}
                  className="compact"
                  disabled={!c.enabled}
                  aria-describedby={c.reason ? `why-${c.id}` : undefined}
                  onClick={() => {
                    close()
                    if (c.id === 'move') startMoving()
                    else act({ type: 'command', command: c.id })
                  }}
                >
                  {c.label}
                  {c.reason && (
                    <span className="option-reason" id={`why-${c.id}`}>
                      {c.reason}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </Bubble>
    )
  }

  // Con los trucos abiertos se cambia la relación: en un asentamiento, solo la suya; en el planeta, la de todos los que te conocen.
  const changeBond = showCheats && onCheat ? (values) => onCheat({ type: 'bond', settlementId: viewing, values }) : null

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

        {selected.knowsGod || changeBond ? (
          <BondMeters values={selected} onChange={changeBond} />
        ) : (
          <p className="hint">Aquí no te conocen. Pulsa a un habitante para revelarte, o muéstrales un milagro.</p>
        )}

        {shamanButton()}

        <h3>Milagros</h3>
        <div className="action-grid three">
          {actions.miracles.map((m) => (
            <button key={m.id} className="compact" disabled={Boolean(asking)} onClick={() => act({ type: 'miracle', miracle: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
        {selected.knowsGod && <p className="hint">Pulsa a un habitante para pedirle algo.</p>}
        <div className="margin-spacer" />
        <button onClick={() => openSettlement(null)}>Volver al planeta</button>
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
          <BondMeters values={bond} onChange={changeBond} />
        ) : (
          <p className="hint">Nadie te conoce todavía. Entra en un asentamiento para revelarte.</p>
        )}

        {shamanButton()}

        <h3>Asentamientos</h3>
        <ul className="settlement-list">
          {settlements.map((s) => (
            <li key={s.id}>
              <button className="link-button" onClick={() => openSettlement(s.id)}>
                <span>
                  {s.name}
                  {s.knowsGod && (
                    <span className="believer-mark" title="Te conocen">
                      {' '}
                      ✦<span className="visually-hidden"> (te conocen)</span>
                    </span>
                  )}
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

  const hoveredSettlement = hovered && settlements.find((s) => s.id === hovered.id)
  const tapText = tapped && tapped.kind !== 'villager' ? describe(tapped) : null

  // El nombre de lo pulsado se quita solo; el bocadillo de un habitante, que tiene botones, se queda.
  useEffect(() => {
    if (!tapped || tapped.kind === 'villager') return
    const timer = setTimeout(() => setTapped(null), NAME_MS)
    return () => clearTimeout(timer)
  }, [tapped])

  const place = moving ? movePanel() : viewing ? settlementPanel() : planetPanel()

  const saveAndMenu = (
    <div className="button-row">
      <button onClick={onSave} disabled={!simState}>
        Guardar
      </button>
      <button onClick={onMenu}>Menú</button>
    </div>
  )

  const optionChecks = (
    <div className="options-panel">
      <label>
        <input type="checkbox" checked={settings.largeText} onChange={(e) => onSettings({ ...settings, largeText: e.target.checked })} />
        Letra más grande
      </label>
      <label>
        <input type="checkbox" checked={settings.reducedMotion} onChange={(e) => onSettings({ ...settings, reducedMotion: e.target.checked })} />
        Sin destellos ni animaciones
      </label>
    </div>
  )

  const statusLine = status && (
    <p className="status" role="status">
      {status}
    </p>
  )

  const chronicle = (
    <>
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
    </>
  )

  const timeRow = (
    <div className="time-row">
      <span>Día {simState?.day ?? '...'}</span>
      <div className="speed-buttons" role="group" aria-label="Velocidad del tiempo">
        {SPEEDS.map((s) => (
          <button
            key={s.value}
            className={`compact ${speed === s.value ? 'selected' : ''}`}
            aria-label={s.label}
            aria-pressed={speed === s.value}
            title={s.label}
            onClick={() => onSpeed(s.value)}
          >
            {s.short}
          </button>
        ))}
      </div>
    </div>
  )

  const cheatPanel = showCheats && onCheat && simState && (
    <CheatPanel simState={simState} viewingId={viewing} onCheat={onCheat} barsPlace={phone ? `en la pestaña ${viewing ? 'Aldea' : 'Planeta'}` : undefined} />
  )

  // Móvil: los dos márgenes repartidos en botones; cada uno abre su parte y, pulsado otra vez, la cierra.
  // El de trucos solo sale si están activados.
  const tabs = [
    { id: 'place', label: viewing ? 'Aldea' : 'Planeta', content: place },
    { id: 'chronicle', label: 'Crónica', content: chronicle, notice: pending?.ignored },
    {
      id: 'menu',
      label: 'Opciones',
      notice: saveFailed,
      content: (
        <>
          {saveAndMenu}
          {statusLine}
          {optionChecks}
          {onCheat && (
            <button
              aria-expanded={showCheats}
              onClick={() => {
                setShowCheats(!showCheats)
                if (!showCheats) setTab('cheats')
              }}
            >
              {showCheats ? 'Cerrar los trucos' : 'Trucos'}
            </button>
          )}
        </>
      ),
    },
    ...(cheatPanel ? [{ id: 'cheats', label: 'Trucos', content: cheatPanel }] : []),
  ]
  const openTab = tabs.find((t) => t.id === tab)

  return (
    <>
      <WindowLayout
        className="game-layout"
        tabs={
          phone && (
            <div className="phone-tabs" role="group" aria-label="Paneles">
              {tabs.map((t) => (
                <button key={t.id} aria-expanded={t === openTab} className={t === openTab ? 'selected' : ''} onClick={() => setTab(t === openTab ? null : t.id)}>
                  {t.label}
                  {t.notice && (
                    <span className="tab-notice">
                      <span className="visually-hidden"> (hay un aviso)</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          )
        }
        left={
          phone
            ? openTab && (
                <>
                  <button className="panel-close" aria-label="Cerrar" onClick={() => setTab(null)}>
                    ×
                  </button>
                  {openTab.content}
                </>
              )
            : place
        }
        right={
          !phone && (
            <>
              {saveAndMenu}
              <button className="compact" aria-expanded={showOptions} onClick={() => setShowOptions(!showOptions)}>
                Opciones
              </button>
              {onCheat && (
                <button className="compact" aria-expanded={showCheats} onClick={() => setShowCheats(!showCheats)}>
                  Trucos
                </button>
              )}
              {showOptions && optionChecks}
              {statusLine}
              {chronicle}
              {timeRow}
            </>
          )
        }
        next={phone && timeRow}
      >
        {viewing ? (
          <SettlementView
            world={world}
            simState={simState}
            settlementId={viewing}
            reducedMotion={settings.reducedMotion}
            autoRotate={settings.autoRotate}
            onAutoRotate={(autoRotate) => onSettings({ ...settings, autoRotate })}
            paused={Boolean(tapped || asking || talk)}
            onTap={(thing) => tap(asking || thing?.kind === 'none' ? null : thing)}
          />
        ) : (
          <WorldView
            world={world}
            simState={simState}
            reducedMotion={settings.reducedMotion}
            onSelectSettlement={(id) => !moving && openSettlement(id)}
            onPickPoint={moving ? pickDestination : null}
            onTap={tap}
            onHover={(thing) => {
              setHovered(thing)
              if (thing) setTapped(null)
            }}
          />
        )}
        {tapped?.kind === 'villager' && viewing && villagerBubble()}
        {tapText && (
          <Bubble key={tapped.at} x={tapped.x} y={tapped.y} fading={!settings.reducedMotion}>
            <p className="bubble-title">{tapText}</p>
          </Bubble>
        )}
        {hoveredSettlement && !viewing && !moving && (
          <Bubble x={hovered.x} y={hovered.y}>
            <p className="bubble-title">{hoveredSettlement.name}</p>
            <p className="bubble-text">
              {stageName(hoveredSettlement.stage)} · {hoveredSettlement.population} habitantes
              {hoveredSettlement.knowsGod ? ' · te conocen' : ''}
            </p>
          </Bubble>
        )}
        {moving && (
          <div className="window-banner">
            Elige adónde quieres que se mude {moving.name}
            {phone && <button onClick={() => setMovingId(null)}>Cancelar</button>}
          </div>
        )}
        {asking && !welcome && (
          <div className="speech-overlay">
            <div className="speech-scene">
              <div className="speech-speaker">
                <CreaturePreview creature={world.species} size={phone ? 90 : 130} />
                <span className="speech-name">Desde {asking.settlementName}</span>
              </div>
              <div className="speech-bubble" role="dialog" aria-label={`Mensaje desde ${asking.settlementName}`}>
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
        {talk && !welcome && <ShamanChat simState={simState} onClose={endTalk} />}
        {welcome && (
          <div className="welcome-overlay">
            <div className="welcome-card" role="dialog">
              <h2>{welcome.message}</h2>
              <p className="hint">
                Mientras no estabas {welcome.days === 1 ? 'ha pasado 1 día' : `han pasado ${welcome.days} días`} en tu mundo. Población: {welcome.population[0]} → {welcome.population[1]}. Asentamientos:{' '}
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
      {!phone && cheatPanel}
    </>
  )
}
