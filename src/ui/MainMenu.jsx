export default function MainMenu({ hasSave, onNewGame, onContinue }) {
  return (
    <div className="main-menu">
      <h1>Juego de dios</h1>
      <button className="primary" onClick={onNewGame}>
        Nueva partida
      </button>
      <button onClick={onContinue} disabled={!hasSave}>
        Continuar
      </button>
    </div>
  )
}
