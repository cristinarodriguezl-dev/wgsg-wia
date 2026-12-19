import { PLANET_SLIDERS, getSliderEffect } from '../data/planetOptions.js'
import PlanetPreview from './PlanetPreview.jsx'

export default function PlanetEditor({ planet, onChange, onBack, onNext }) {
  function setValue(key, value) {
    onChange({ ...planet, [key]: Number(value) })
  }

  return (
    <div className="editor">
      <h2>Crea tu planeta</h2>
      <div className="editor-body">
        <PlanetPreview planet={planet} />
        <div className="editor-controls">
          {PLANET_SLIDERS.map((slider) => (
            <label key={slider.key} className="slider">
              <span className="slider-label">
                {slider.label}: {planet[slider.key]}%
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={planet[slider.key]}
                onChange={(event) => setValue(slider.key, event.target.value)}
              />
              <span className="hint">{getSliderEffect(slider, planet[slider.key])}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="editor-actions">
        <button onClick={onBack}>Atrás</button>
        <button className="primary" onClick={onNext}>
          Siguiente: tu especie
        </button>
      </div>
    </div>
  )
}
