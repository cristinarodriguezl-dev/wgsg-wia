import { useEffect, useState } from 'react'
import {
  BODY_OPTIONS,
  CREATURE_COLORS,
  TRAITS,
  TRAIT_BUDGET,
  TRAIT_MAX,
  TRAIT_MIN,
} from '../data/creatureParts.js'
import { availableVariants, findBody } from '../render/creatureImage.js'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'

export default function CreatureEditor({ creature, onChange, onBack, onNext }) {
  // Variantes cuya imagen existe; las demás no se enseñan.
  const [available, setAvailable] = useState(new Set())
  useEffect(() => {
    availableVariants().then(setAvailable)
  }, [])

  const usedPoints = Object.values(creature.traits).reduce((sum, value) => sum + value, 0)
  const freePoints = TRAIT_BUDGET - usedPoints
  const canFinish = creature.name.trim().length > 0
  const body = findBody(creature.parts.body)
  const variants = body.variants.filter((v) => available.has(body.id + '-' + v.id))

  function setBody(id) {
    // Si el cuerpo nuevo tiene la misma variante (p. ej. "con cuernos"), se mantiene.
    const keep = findBody(id).variants.some((v) => v.id === creature.parts.variant)
    onChange({ ...creature, parts: { body: id, variant: keep ? creature.parts.variant : 'none' } })
  }

  function setVariant(id) {
    onChange({ ...creature, parts: { ...creature.parts, variant: id } })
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
                  onClick={() => setBody(body.id)}
                >
                  <img src={body.src} alt="" />
                  <span>{body.label}</span>
                </button>
              ))}
            </div>
          </div>

          {variants.length > 0 && (
            <div className="field">
              <span className="field-label">Variante</span>
              <div className="body-grid">
                {[{ id: 'none', label: 'Básico', src: body.src }, ...variants].map((variant) => (
                  <button
                    key={variant.id}
                    className={(creature.parts.variant ?? 'none') === variant.id ? 'body-option selected' : 'body-option'}
                    onClick={() => setVariant(variant.id)}
                  >
                    <img src={variant.src} alt="" />
                    <span>{variant.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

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
