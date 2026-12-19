import { useEffect, useState } from 'react'
import {
  BODY_OPTIONS,
  CREATURE_COLORS,
  EXTRA_SLOTS,
  TRAITS,
  TRAIT_BUDGET,
  TRAIT_MAX,
  TRAIT_MIN,
} from '../data/creatureParts.js'
import { availableExtraOptions, findBody } from '../render/creatureImage.js'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'

export default function CreatureEditor({ creature, onChange, onBack, onNext }) {
  // Extras cuya imagen existe; los demás no se enseñan.
  const [available, setAvailable] = useState(new Set())
  useEffect(() => {
    availableExtraOptions().then(setAvailable)
  }, [])

  const usedPoints = Object.values(creature.traits).reduce((sum, value) => sum + value, 0)
  const freePoints = TRAIT_BUDGET - usedPoints
  const canFinish = creature.name.trim().length > 0
  const body = findBody(creature.parts.body)
  const extraSlots = EXTRA_SLOTS.filter((slot) => !body.noExtras?.includes(slot.key))
    .map((slot) => ({
      ...slot,
      options: slot.options.filter((o) => available.has(o.id + '@' + slot.key)),
    }))
    .filter((slot) => slot.options.length > 0)

  function setPart(slotKey, optionId) {
    const parts = { ...creature.parts, [slotKey]: optionId }
    // Al cambiar de cuerpo se quitan los extras que ese cuerpo no admite.
    if (slotKey === 'body') for (const key of findBody(optionId).noExtras ?? []) parts[key] = 'none'
    onChange({ ...creature, parts })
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

  function renderSwatches(which, label) {
    return (
      <div className="field">
        <span className="field-label">{label}</span>
        <div className="swatches">
          {CREATURE_COLORS.map((color) => (
            <button
              key={color.id}
              title={color.label}
              aria-label={color.label}
              className={`swatch ${color.hex ? '' : 'swatch-original'} ${creature.colors[which] === color.hex ? 'selected' : ''}`}
              style={color.hex ? { background: color.hex } : undefined}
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
                  onClick={() => setPart('body', body.id)}
                >
                  <img src={body.src} alt="" />
                  <span>{body.label}</span>
                </button>
              ))}
            </div>
          </div>

          {extraSlots.map((slot) => (
            <div key={slot.key} className="field">
              <span className="field-label">{slot.label}</span>
              <div className="chips">
                {[{ id: 'none', label: 'Nada' }, ...slot.options].map((option) => (
                  <button
                    key={option.id}
                    className={(creature.parts[slot.key] ?? 'none') === option.id ? 'chip selected' : 'chip'}
                    onClick={() => setPart(slot.key, option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ))}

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

          {renderSwatches('main', 'Color')}
          {extraSlots.length > 0 && renderSwatches('second', 'Color de los extras')}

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
      <CreaturePreview creature={creature} size={420} />
    </WindowLayout>
  )
}
