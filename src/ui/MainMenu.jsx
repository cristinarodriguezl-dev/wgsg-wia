import { useState } from 'react'
import GameTitle from './GameTitle.jsx'

const describe = (save) => `${save.data.species?.name || 'Sin nombre'}, día ${save.data.day ?? 1}`

// save: partida de la cuenta. oldSave: la que quedó en el navegador antes de que hubiera cuentas.
export default function MainMenu({ email, admin, save, oldSave, loadState, error, onRetry, onNewGame, onContinue, onMoveOldSave, onKeepAccountSave, onLogOut }) {
  const [confirming, setConfirming] = useState(false)
  const [moving, setMoving] = useState(false)

  async function moveOldSave() {
    setMoving(true)
    await onMoveOldSave()
    setMoving(false)
  }

  function content() {
    if (loadState === 'loading') return <p role="status">Buscando tu partida...</p>
    if (loadState === 'error') {
      return (
        <>
          <p role="alert">No se ha podido abrir tu partida. Comprueba internet y vuelve a probar.</p>
          <button className="primary" onClick={onRetry}>
            Reintentar
          </button>
        </>
      )
    }
    if (oldSave) {
      return (
        <>
          <p>
            {save
              ? 'Tienes una partida en tu cuenta y otra en este navegador. ¿Con cuál te quedas?'
              : `En este navegador hay una partida (${describe(oldSave)}). ¿Quieres pasarla a tu cuenta?`}
          </p>
          {save && <p className="hint">Si eliges la de este navegador, sustituirá a la de tu cuenta.</p>}
          <button className={save ? '' : 'primary'} disabled={moving} onClick={moveOldSave}>
            {save ? `La de este navegador (${describe(oldSave)})` : 'Pasarla a mi cuenta'}
          </button>
          <button disabled={moving} onClick={onKeepAccountSave}>
            {save ? `La de mi cuenta (${describe(save)})` : 'Ahora no'}
          </button>
        </>
      )
    }
    if (confirming) {
      return (
        <>
          <p>La partida nueva sustituirá a la que tienes ({describe(save)}).</p>
          <button className="primary" onClick={onNewGame}>
            Empezar de nuevo
          </button>
          <button onClick={() => setConfirming(false)}>Cancelar</button>
        </>
      )
    }
    return (
      <>
        <button className="primary" onClick={save ? () => setConfirming(true) : onNewGame}>
          Nueva partida
        </button>
        <button onClick={onContinue} disabled={!save}>
          Continuar
        </button>
      </>
    )
  }

  return (
    <main className="main-menu">
      <GameTitle />
      <div className="menu-panel">
        {content()}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="account-row">
          <p className="hint">{email}</p>
          {admin && <p className="hint">Cuenta de administración</p>}
          <button className="text-button" onClick={onLogOut}>
            Cerrar sesión
          </button>
        </div>
      </div>
    </main>
  )
}
