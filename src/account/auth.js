// Registro, inicio y cierre de sesión. Las contraseñas las guarda y comprueba Firebase: el juego nunca las almacena.
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import { auth } from './firebase.js'

export const MIN_PASSWORD_LENGTH = 8

// Avisa con el usuario cada vez que alguien entra, y con null cuando sale.
export const watchUser = (onChange) => onAuthStateChanged(auth, onChange)

export async function register(email, password) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password)
  // Si el correo de verificación falla, la cuenta ya está creada y se puede jugar igual.
  sendEmailVerification(user).catch(() => {})
}

export const logIn = (email, password) => signInWithEmailAndPassword(auth, email, password)

export const logInWithGoogle = () => signInWithPopup(auth, new GoogleAuthProvider())

// No se dice si la cuenta existe, para no revelar quién juega.
export async function sendPasswordReset(email) {
  try {
    await sendPasswordResetEmail(auth, email)
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error
  }
}

export const logOut = () => signOut(auth)

const ERROR_TEXT = {
  'auth/email-already-in-use': 'Ya hay una cuenta con ese correo.',
  'auth/invalid-email': 'Ese correo no es válido.',
  'auth/missing-email': 'Escribe tu correo.',
  'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
  'auth/user-not-found': 'El correo o la contraseña no son correctos.',
  'auth/wrong-password': 'El correo o la contraseña no son correctos.',
  'auth/user-disabled': 'Esta cuenta está desactivada.',
  'auth/weak-password': 'La contraseña es demasiado fácil de adivinar.',
  'auth/password-does-not-meet-requirements': 'La contraseña es demasiado fácil de adivinar.',
  'auth/too-many-requests': 'Demasiados intentos seguidos. Espera un poco y vuelve a probar.',
  'auth/network-request-failed': 'No hay conexión. Comprueba internet y vuelve a probar.',
  'auth/popup-blocked': 'El navegador ha bloqueado la ventana de Google.',
  'auth/unauthorized-domain': 'Esta dirección web no está autorizada en Firebase.',
}

// Texto para el jugador, o null si no ha sido un fallo (cerró la ventana de Google).
export function authErrorText(error) {
  if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') return null
  return ERROR_TEXT[error.code] ?? 'Algo ha fallado. Vuelve a probar.'
}
