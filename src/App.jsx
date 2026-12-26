import { useEffect, useState } from 'react'
import AuthScreen from './ui/AuthScreen.jsx'
import Game from './ui/Game.jsx'
import { isConfigured } from './account/firebase.js'
import { watchUser } from './account/auth.js'

const SETTINGS_KEY = 'god-game-settings'

// Opciones de accesibilidad y giro automático de la aldea. Se guardan en el navegador para la próxima vez.
const DEFAULT_SETTINGS = { largeText: false, reducedMotion: false, autoRotate: true }

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

// La puerta del juego: sin sesión iniciada solo se ve la pantalla de entrar.
export default function App() {
  // undefined: aún no se sabe si hay sesión; null: no la hay.
  const [user, setUser] = useState(undefined)
  const [settings, setSettings] = useState(loadSettings)

  // La letra grande se aplica a toda la página con una clase en <html>.
  useEffect(() => {
    document.documentElement.classList.toggle('large-text', settings.largeText)
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  }, [settings])

  useEffect(() => (isConfigured ? watchUser(setUser) : undefined), [])

  let content
  if (!isConfigured) content = <p role="alert">Falta configurar Firebase en src/account/firebaseConfig.js.</p>
  else if (user === undefined) content = <p role="status">Cargando...</p>
  else if (user === null) content = <AuthScreen />
  // Con key, al cambiar de cuenta el juego empieza de cero y no se mezclan partidas.
  else content = <Game key={user.uid} user={user} settings={settings} onSettings={setSettings} />

  return <div className="app">{content}</div>
}
