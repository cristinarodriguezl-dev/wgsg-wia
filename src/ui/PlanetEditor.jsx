import { PLANET_SLIDERS, getSliderEffect } from '../data/planetOptions.js'
import PlanetPreview from './PlanetPreview.jsx'
import WindowLayout from './WindowLayout.jsx'

export default function PlanetEditor({ planet, onChange, onBack, onNext }) {
  function setValue(key, value) {
    onChange({ ...planet, [key]: Number(value) })
  }

  return (
    <WindowLayout
      title="Crea tu planeta"
      sceneClass="scene-space"
      left={
        <>
          <p className="hint">
            Ajusta las barras para dar forma al mundo donde vivirá tu especie. Cada valor tiene
            consecuencias para la vida.
          </p>
          <div className="margin-spacer" />
          <button onClick={onBack}>Atrás</button>
        </>
      }
      right={
        <>
          {PLANET_SLIDERS.map((slider) => (
            <label key={slider.key} className="field">
              <span className="field-label">
                {slider.label}{' '}
                <span className="field-value">
                  {planet[slider.key]}
                  {slider.unit}
                </span>
              </span>
              <input
                type="range"
                min={slider.min}
                max={slider.max}
                value={planet[slider.key]}
                onChange={(event) => setValue(slider.key, event.target.value)}
              />
              <span className="hint">{getSliderEffect(slider, planet[slider.key])}</span>
            </label>
          ))}
          <div className="margin-spacer" />
          <button className="primary" onClick={onNext}>
            Siguiente: tu especie
          </button>
        </>
      }
    >
      <PlanetPreview planet={planet} size={420} />
    </WindowLayout>
  )
}
