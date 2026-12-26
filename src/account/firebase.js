// Conexión con Firebase: las cuentas (Auth) y la base de datos de las partidas (Firestore).
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite'
import { firebaseConfig } from './firebaseConfig.js'

// Con VITE_FIREBASE_EMULATOR=1 se usa el simulador de Firebase de este ordenador, para probar sin tocar cuentas reales.
const useEmulator = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATOR === '1'

export const isConfigured = useEmulator || firebaseConfig.apiKey !== ''

const app = isConfigured ? initializeApp(useEmulator ? { apiKey: 'demo', projectId: 'demo-god-game' } : firebaseConfig) : null

export const auth = app && getAuth(app)
export const db = app && getFirestore(app)

if (auth) auth.languageCode = 'es' // idioma de los correos que envía Firebase

if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
