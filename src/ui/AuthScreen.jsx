import { useState } from 'react'
import { authErrorText, logIn, logInWithGoogle, MIN_PASSWORD_LENGTH, register, sendPasswordReset } from '../account/auth.js'

const TEXTS = {
  login: { title: 'Iniciar sesión', submit: 'Entrar' },
  register: { title: 'Crear cuenta', submit: 'Crear cuenta' },
  reset: { title: 'Recuperar contraseña', submit: 'Enviar correo' },
}

// Iniciar sesión, crear cuenta y recuperar la contraseña: el mismo formulario en tres modos.
// Al entrar no hace falta avisar a nadie: App se entera por watchUser y enseña el juego.
export default function AuthScreen() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  function changeMode(next) {
    setMode(next)
    setPassword('')
    setError(null)
    setNotice(null)
  }

  async function run(task) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await task()
    } catch (e) {
      setError(authErrorText(e))
    }
    setBusy(false)
  }

  function handleSubmit(event) {
    event.preventDefault()
    run(async () => {
      if (mode === 'login') return logIn(email, password)
      if (mode === 'register') return register(email, password)
      await sendPasswordReset(email)
      setNotice('Si hay una cuenta con ese correo, te llegará un mensaje para cambiar la contraseña.')
    })
  }

  return (
    <main className="main-menu">
      <div className="menu-panel auth-panel">
        <h1 className="screen-title">{import.meta.env.VITE_GAME_NAME}</h1>
        <h2>{TEXTS[mode].title}</h2>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field-label">Correo</span>
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          {mode !== 'reset' && (
            <>
              <label className="field">
                <span className="field-label">Contraseña</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required
                  minLength={mode === 'register' ? MIN_PASSWORD_LENGTH : undefined}
                  aria-describedby={mode === 'register' ? 'password-hint' : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {mode === 'register' && (
                <p className="hint" id="password-hint">
                  Mínimo {MIN_PASSWORD_LENGTH} caracteres.
                </p>
              )}
              <label className="check-row">
                <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
                Mostrar contraseña
              </label>
            </>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}

          <button className="primary" type="submit" disabled={busy}>
            {TEXTS[mode].submit}
          </button>
        </form>

        {mode !== 'reset' && (
          <button disabled={busy} onClick={() => run(logInWithGoogle)}>
            Continuar con Google
          </button>
        )}

        <div className="auth-links">
          {mode === 'login' && (
            <>
              <button className="text-button" onClick={() => changeMode('register')}>
                Crear cuenta
              </button>
              <button className="text-button" onClick={() => changeMode('reset')}>
                He olvidado la contraseña
              </button>
            </>
          )}
          {mode !== 'login' && (
            <button className="text-button" onClick={() => changeMode('login')}>
              Volver a iniciar sesión
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
