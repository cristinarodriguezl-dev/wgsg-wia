import {
  ACCENT_COLORS,
  BODY_OPTIONS,
  CREATURE_COLORS,
  EYE_COLORS,
  TRAITS,
  TRAIT_BUDGET,
  TRAIT_MAX,
  TRAIT_MIN,
} from '../data/creatureParts.js'
import { PART_LABELS, PARTS_BY_BODY } from '../render/pixelCreature.js'
import { extrasOf } from '../render/pixelArt.js'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'

export default function CreatureEditor({ creature, onChange, onBack, onNext }) {
  const usedPoints = Object.values(creature.traits).reduce((sum, value) => sum + value, 0)
  const freePoints = TRAIT_BUDGET - usedPoints
  const canFinish = creature.name.trim().length > 0
  const extras = extrasOf(creature)
  const parts = PARTS_BY_BODY[creature.parts.body] ?? []

  function setBody(id) {
    // Al cambiar de cuerpo se quedan las piezas que también tenga el nuevo.
    onChange({ ...creature, parts: { body: id, extras: extras.filter((p) => PARTS_BY_BODY[id].includes(p)) } })
  }

  // Las piezas se ponen y se quitan; se pueden combinar todas las que quieras.
  function togglePart(id) {
    const next = extras.includes(id) ? extras.filter((p) => p !== id) : [...extras, id]
    onChange({ ...creature, parts: { body: creature.parts.body, extras: next } })
  }

  function setColor(which, hex) {
    onChange({ ...creature, colors: { ...creature.colors, [which]: hex } })
  }

  function changeTrait(key, delta) {
    const next = creature.traits[key] + delta
    if (next < TRAIT_MIN || next > TRAIT_MAX) return
    if (delta > 0 && freePoints <= 0) return
    onChange({ ...creature, traits: { ...creature.traits, [key]: next } })
  }

  function renderSwatches(which, label, colors) {
    return (
      <div className="field">
        <span className="field-label">{label}</span>
        <div className="swatches">
          {colors.map((color) => (
            <button
              key={color.id}
              title={color.label}
              aria-label={color.label}
              aria-pressed={creature.colors[which] === color.hex}
              className={`swatch ${creature.colors[which] === color.hex ? 'selected' : ''}`}
              style={{ background: color.hex }}
              onClick={() => setColor(which, color.hex)}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <WindowLayout
      title="Crea tu especie"
      sceneClass="scene-ground"
      left={
        <>
          <div className="field">
            <span className="field-label">Cuerpo</span>
            <div className="body-grid">
              {BODY_OPTIONS.map((body) => (
                <button
                  key={body.id}
                  className={creature.parts.body === body.id ? 'body-option selected' : 'body-option'}
                  aria-pressed={creature.parts.body === body.id}
                  onClick={() => setBody(body.id)}
                >
                  <CreaturePreview creature={{ ...creature, parts: { body: body.id, extras: [] } }} size={56} />
                  <span>{body.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Piezas</span>
            <div className="body-grid">
              {parts.map((id) => (
                <button key={id} className={extras.includes(id) ? 'body-option selected' : 'body-option'} aria-pressed={extras.includes(id)} onClick={() => togglePart(id)}>
                  <CreaturePreview creature={{ ...creature, parts: { body: creature.parts.body, extras: [id] } }} size={56} />
                  <span>{PART_LABELS[id]}</span>
                </button>
              ))}
            </div>
            <span className="hint">Puedes combinar todas las que quieras.</span>
          </div>

          <div className="margin-spacer" />
          <button onClick={onBack}>Atrás</button>
        </>
      }
      right={
        <>
          <label className="field">
            <span className="field-label">Nombre de la especie</span>
            <input
              type="text"
              maxLength={20}
              value={creature.name}
              placeholder="Escribe un nombre"
              onChange={(event) => onChange({ ...creature, name: event.target.value })}
            />
          </label>

          {renderSwatches('main', 'Color', CREATURE_COLORS)}
          {renderSwatches('accent', 'Color de los detalles', ACCENT_COLORS)}
          {renderSwatches('eyes', 'Color de los ojos', EYE_COLORS)}

          <div className="field">
            <span className="field-label">
              Rasgos <span className="field-value">puntos libres: {freePoints}</span>
            </span>
            {TRAITS.map((trait) => (
              <div key={trait.key} className="trait" title={trait.hint}>
                <span className="trait-name">{trait.label}</span>
                <button className="small" onClick={() => changeTrait(trait.key, -1)}>
                  −
                </button>
                <span className="trait-value">{creature.traits[trait.key]}</span>
                <button className="small" onClick={() => changeTrait(trait.key, +1)}>
                  +
                </button>
              </div>
            ))}
            <span className="hint">Para subir un rasgo tienes que bajar otro.</span>
          </div>

          <div className="margin-spacer" />
          <button className="primary" onClick={onNext} disabled={!canFinish}>
            Crear el mundo
          </button>
        </>
      }
    >
      <CreaturePreview creature={creature} size={400} />
    </WindowLayout>
  )
}
