// Guardado y carga de partidas en IndexedDB (la base de datos del navegador).
import { openDB } from 'idb'

const DB_NAME = 'god-game'
const DB_VERSION = 1
const STORE_NAME = 'saves'

const dbPromise = openDB(DB_NAME, DB_VERSION, {
  upgrade(db) {
    db.createObjectStore(STORE_NAME)
  },
})

export async function saveGame(slot, data) {
  const db = await dbPromise
  await db.put(STORE_NAME, { data, savedAt: Date.now() }, slot)
}

// Devuelve la partida y cuándo se guardó (para saber cuánto tiempo has estado fuera).
export async function loadGame(slot) {
  const db = await dbPromise
  const save = await db.get(STORE_NAME, slot)
  return save ? { data: save.data, savedAt: save.savedAt } : null
}

export async function hasSavedGame(slot) {
  const db = await dbPromise
  const key = await db.getKey(STORE_NAME, slot)
  return key !== undefined
}
