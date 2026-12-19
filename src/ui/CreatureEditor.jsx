import {
  CREATURE_COLORS,
  PART_SLOTS,
  TRAITS,
  TRAIT_BUDGET,
  TRAIT_MAX,
  TRAIT_MIN,
} from '../data/creatureParts.js'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'

// Cuerpo, ojos, extremidades, boca y cabeza a la izquierda; cola, alas y patrón a la derecha.
const LEFT_SLOTS = PART_SLOTS.slice(0, 5)
const RIGHT_SLOTS = PART_SLOTS.slice(5)

export default function CreatureEditor({ creature, onChange, onBack, onNext }) {
  const usedPoints = Object.values(creature.traits).reduce((sum, value) => sum + value, 0)
  const freePoints = TRAIT_BUDGET - usedPoints
  const canFinish = creature.name.trim().length > 0

  function setPart(slotKey, optionId) {
    onChange({ ...creature, parts: { ...creature.parts, [slotKey]: optionId } })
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

  function renderSlot(slot) {
    return (
      <div key={slot.key} className="field">
        <span className="field-label">{slot.label}</span>
        <div className="chips">
          {slot.options.map((option) => (
            <button
              key={option.id}
              className={creature.parts[slot.key] === option.id ? 'chip selected' : 'chip'}
              onClick={() => setPart(slot.key, option.id)}
            >
              {option.label}
            </button>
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
          {LEFT_SLOTS.map(renderSlot)}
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

          {[
            { which: 'main', label: 'Color principal' },
            { which: 'second', label: 'Color secundario' },
          ].map(({ which, label }) => (
            <div key={which} className="field">
              <span className="field-label">{label}</span>
              <div className="swatches">
                {CREATURE_COLORS.map((color) => (
                  <button
                    key={color.id}
                    title={color.label}
                    aria-label={color.label}
                    className={creature.colors[which] === color.hex ? 'swatch selected' : 'swatch'}
                    style={{ background: color.hex }}
                    onClick={() => setColor(which, color.hex)}
                  />
                ))}
              </div>
            </div>
          ))}

          {RIGHT_SLOTS.map(renderSlot)}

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
      <CreaturePreview creature={creature} size={380} />
    </WindowLayout>
  )
}
