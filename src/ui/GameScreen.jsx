import WorldView from './WorldView.jsx'
import CreaturePreview from './CreaturePreview.jsx'

export default function GameScreen({ world, simState, status, onSave, onMenu }) {
  return (
    <div className="game-screen">
      <WorldView world={world} />
      <aside className="side-panel">
        <div className="species-card">
          <CreaturePreview creature={world.species} size={64} />
          <div>
            <h2>{world.species.name}</h2>
            <p>Población: {simState?.population ?? '...'}</p>
          </div>
        </div>
        <p className="hint">Tick: {simState?.tick ?? '...'}</p>

        <h3>Animales del planeta</h3>
        <ul className="animal-list">
          {world.animals.map((animal) => (
            <li key={animal.id}>
              <CreaturePreview creature={animal} size={40} />
              <div>
                <strong>{animal.name}</strong>
                <span className="hint">
                  {animal.role} · {animal.diet}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="buttons">
          <button onClick={onSave} disabled={!simState}>
            Guardar
          </button>
          <button onClick={onMenu}>Menú</button>
        </div>
        <p className="status">{status}</p>
      </aside>
    </div>
  )
}
