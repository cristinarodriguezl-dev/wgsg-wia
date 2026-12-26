import {
  BODY_OPTIONS,
  CREATURE_COLORS,
  EYE_COLORS,
  TRAITS,
  TRAIT_BUDGET,
  TRAIT_MAX,
  TRAIT_MIN,
} from '../data/creatureParts.js'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'
import { usePhone } from './usePhone.js'

export default function CreatureEditor({ creature, onChange, onBack, onNext }) {
  const phone = usePhone()
  const usedPoints = Object.values(creature.traits).reduce((sum, value) => sum + value, 0)
  const freePoints = TRAIT_BUDGET - usedPoints
  const canFinish = creature.name.trim().length > 0

  // Por ahora cada cuerpo es de una pieza: solo se elige el cuerpo y sus colores.
  function setBody(id) {
    onChange({ ...creature, parts: { body: id } })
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
                  <CreaturePreview creature={{ ...creature, parts: { body: body.id } }} size={64} />
                  <span>{body.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      }
      back={<button onClick={onBack}>Atrás</button>}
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
          {renderSwatches('eyes', 'Color de los ojos', EYE_COLORS)}

          <div className="field">
            <span className="field-label">
              Rasgos <span className="field-value">puntos libres: {freePoints}</span>
            </span>
            {TRAITS.map((trait) => (
              <div key={trait.key} className="trait" title={trait.hint}>
                <span className="trait-name">{trait.label}</span>
                <button className="small" aria-label={`Bajar ${trait.label}`} onClick={() => changeTrait(trait.key, -1)}>
                  −
                </button>
                <span className="trait-value">{creature.traits[trait.key]}</span>
                <button className="small" aria-label={`Subir ${trait.label}`} onClick={() => changeTrait(trait.key, +1)}>
                  +
                </button>
              </div>
            ))}
            <span className="hint">Para subir un rasgo tienes que bajar otro.</span>
          </div>
        </>
      }
      next={
        <button className="primary" onClick={onNext} disabled={!canFinish}>
          Crear el mundo
        </button>
      }
    >
      <CreaturePreview creature={creature} size={phone ? 150 : 220} />
    </WindowLayout>
  )
}
