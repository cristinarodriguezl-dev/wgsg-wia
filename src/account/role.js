// Quién es administrador: las cuentas que tienen un documento en admins/{uid} de Firestore.
// Ese documento solo se puede crear a mano en la consola de Firebase; desde el juego está prohibido (firestore.rules).
import { doc, getDoc } from 'firebase/firestore/lite'
import { db } from './firebase.js'

export async function isAdmin(uid) {
  const snapshot = await getDoc(doc(db, 'admins', uid))
  return snapshot.exists()
}
