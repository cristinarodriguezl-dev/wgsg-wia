// La partida guardada en la cuenta: un documento de Firestore por jugador, en saves/{uid}.
import { doc, getDoc, setDoc } from 'firebase/firestore/lite'
import { db } from '../account/firebase.js'

const saveDoc = (uid) => doc(db, 'saves', uid)

// La partida va como texto (JSON) porque Firestore no admite listas dentro de listas.
export async function saveToCloud(uid, { data, savedAt }) {
  await setDoc(saveDoc(uid), { data: JSON.stringify(data), savedAt })
}

export async function loadFromCloud(uid) {
  const snapshot = await getDoc(saveDoc(uid))
  if (!snapshot.exists()) return null
  const { data, savedAt } = snapshot.data()
  return { data: JSON.parse(data), savedAt }
}
