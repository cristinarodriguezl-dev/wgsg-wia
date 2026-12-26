// Une los dos sitios donde se guarda la partida de una cuenta:
// - La cuenta (Firestore): es la que se puede seguir desde otro ordenador.
// - Una copia en el navegador (IndexedDB): se guarda al instante, aunque cierres la pestaña de golpe o falle internet.
import { loadFromCloud, saveToCloud } from './cloudSave.js'
import { deleteGame, loadGame, saveGame } from './saveStore.js'

// Donde se guardaba la partida antes de que hubiera cuentas.
const OLD_SLOT = 'main'

export const saveLocalCopy = (uid, data) => saveGame(uid, data)

// Los envíos van en fila, para que uno antiguo que tarde no pise a otro más nuevo.
let lastUpload = Promise.resolve()

export async function saveToAccount(uid, data) {
  const savedAt = Date.now()
  await saveGame(uid, data, savedAt)
  const upload = lastUpload.then(() => saveToCloud(uid, { data, savedAt }))
  lastUpload = upload.catch(() => {})
  return upload
}

// La más reciente de las dos. Si no se llega a la cuenta da error, en vez de decir que no hay partida:
// así no se empieza otra encima de la que sí existe.
export async function loadFromAccount(uid) {
  const [cloud, local] = await Promise.all([loadFromCloud(uid), loadGame(uid)])
  if (!cloud || !local) return cloud ?? local
  return local.savedAt > cloud.savedAt ? local : cloud
}

export const loadOldSave = () => loadGame(OLD_SLOT)

// Pasa a la cuenta la partida de antes de las cuentas. Solo se quita de su sitio antiguo cuando ya está subida.
export async function moveOldSaveToAccount(uid, oldSave) {
  const awayMs = Date.now() - (oldSave.savedAt ?? Date.now())
  // Se guarda con fecha de hoy; el tiempo que llevaba parada se apunta aparte para no perderlo.
  const data = { ...oldSave.data, awayCarryMs: (oldSave.data.awayCarryMs ?? 0) + awayMs }
  await saveToAccount(uid, data)
  await deleteGame(OLD_SLOT)
}
