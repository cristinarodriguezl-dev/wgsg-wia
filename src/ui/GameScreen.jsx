import WorldView from './WorldView.jsx'
import CreaturePreview from './CreaturePreview.jsx'
import WindowLayout from './WindowLayout.jsx'

export default function GameScreen({ world, simState, status, onSave, onMenu }) {
  return (
    <WindowLayout
      left={
        <>
          <div className="species-card">
            <CreaturePreview creature={world.species} size={84} />
            <div>
              <h2>{world.species.name}</h2>
              <p className="hint">Población: {simState?.population ?? '...'}</p>
            </div>
          </div>

          <h3>Animales del planeta</h3>
          <ul className="animal-list">
            {world.animals.map((animal) => (
              <li key={animal.id}>
                <CreaturePreview creature={animal} size={52} />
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
      }
      right={
        <>
          <button onClick={onSave} disabled={!simState}>
            Guardar
          </button>
          <button onClick={onMenu}>Menú</button>
          <p className="status">{status}</p>
          <div className="margin-spacer" />
          <p className="hint">Tick: {simState?.tick ?? '...'}</p>
        </>
      }
    >
      <WorldView world={world} />
    </WindowLayout>
  )
}
