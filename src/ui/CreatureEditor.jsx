import {
  CREATURE_COLORS,
  PART_SLOTS,
  TRAITS,
  TRAIT_BUDGET,
  TRAIT_MAX,
  TRAIT_MIN,
} from '../data/creatureParts.js'
import CreaturePreview from './CreaturePreview.jsx'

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

  return (
    <div className="editor">
      <h2>Crea tu especie</h2>
      <div className="editor-body">
        <div className="creature-column">
          <CreaturePreview creature={creature} size={200} />
          <label className="name-field">
            Nombre de la especie
            <input
              type="text"
              maxLength={20}
              value={creature.name}
              placeholder="Escribe un nombre"
              onChange={(event) => onChange({ ...creature, name: event.target.value })}
            />
          </label>
        </div>

        <div className="editor-controls">
          {PART_SLOTS.map((slot) => (
            <div key={slot.key} className="option-row">
              <span className="slider-label">{slot.label}</span>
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
          ))}

          {[
            { which: 'main', label: 'Color principal' },
            { which: 'second', label: 'Color secundario' },
          ].map(({ which, label }) => (
            <div key={which} className="option-row">
              <span className="slider-label">{label}</span>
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

          <div className="option-row">
            <span className="slider-label">Rasgos (puntos libres: {freePoints})</span>
            {TRAITS.map((trait) => (
              <div key={trait.key} className="trait">
                <span className="trait-name">{trait.label}</span>
                <button onClick={() => changeTrait(trait.key, -1)}>−</button>
                <span className="trait-value">{creature.traits[trait.key]}</span>
                <button onClick={() => changeTrait(trait.key, +1)}>+</button>
                <span className="hint">{trait.hint}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="editor-actions">
        <button onClick={onBack}>Atrás</button>
        <button className="primary" onClick={onNext} disabled={!canFinish}>
          Crear el mundo
        </button>
      </div>
    </div>
  )
}
