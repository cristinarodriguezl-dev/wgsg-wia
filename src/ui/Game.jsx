import { useCallback, useEffect, useRef, useState } from 'react'
import MainMenu from './MainMenu.jsx'
import PlanetEditor from './PlanetEditor.jsx'
import CreatureEditor from './CreatureEditor.jsx'
import GameScreen from './GameScreen.jsx'
import { DEFAULT_PLANET } from '../data/planetOptions.js'
import { DEFAULT_CREATURE } from '../data/creatureParts.js'
import { PREDEFINED_ANIMALS } from '../data/animals.js'
import { logOut } from '../account/auth.js'
import { isAdmin } from '../account/role.js'
import { loadFromAccount, loadOldSave, moveOldSaveToAccount, saveLocalCopy, saveToAccount } from '../save/accountSave.js'

// Guardado automático: en el navegador muy a menudo; en la cuenta menos, porque Firebase tiene un máximo diario gratis.
const LOCAL_SAVE_MS = 10_000
const CLOUD_SAVE_MS = 120_000

const SAVE_ERROR = 'No se ha podido guardar en tu cuenta. Se ha guardado en este navegador.'

// Si ya se eligió la partida de la cuenta, no se vuelve a preguntar por la que quedó en el navegador.
const keptAccountKey = (uid) => `god-game-kept-account-save-${uid}`

// El juego de una cuenta: menú, editores y partida.
export default function Game({ user, settings, onSettings }) {
  const uid = user.uid
  const [admin, setAdmin] = useState(false)
  const workerRef = useRef(null)
  const [screen, setScreen] = useState('menu')
  const [save, setSave] = useState(null)
  const [oldSave, setOldSave] = useState(null)
  const [loadState, setLoadState] = useState('loading')
  const [menuError, setMenuError] = useState(null)
  const [planet, setPlanet] = useState(DEFAULT_PLANET)
  const [creature, setCreature] = useState(DEFAULT_CREATURE)
  // Lo que se dibuja: solo cambia al crear o cargar un mundo, no en cada tick.
  const [world, setWorld] = useState(null)
  const [simState, setSimState] = useState(null)
  // El último estado, a mano para el guardado automático (null fuera de la partida).
  const latestState = useRef(null)
  const [status, setStatus] = useState('')
  const [welcome, setWelcome] = useState(null)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    const worker = new Worker(new URL('../sim/worker.js', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event) => {
      if (event.data.type === 'state') {
        latestState.current = event.data.state
        setSimState(event.data.state)
      } else if (event.data.type === 'welcome') {
        setWelcome(event.data.welcome)
      }
    }
    workerRef.current = worker

    return () => worker.terminate()
  }, [])

  const findSaves = useCallback(() => {
    return Promise.all([loadFromAccount(uid), loadOldSave()]).then(
      ([accountSave, browserSave]) => {
        setSave(accountSave)
        setOldSave(localStorage.getItem(keptAccountKey(uid)) ? null : browserSave)
        setLoadState('ready')
      },
      () => setLoadState('error'),
    )
  }, [uid])

  useEffect(() => {
    findSaves()
  }, [findSaves])

  // Si no se puede comprobar, se trata como una cuenta normal.
  useEffect(() => {
    isAdmin(uid).then(setAdmin, () => setAdmin(false))
  }, [uid])

  // Guarda la partida en la cuenta y en el navegador. Devuelve si ha llegado a la cuenta.
  const saveNow = useCallback(async () => {
    const state = latestState.current
    if (!state) return true
    setSave({ data: state, savedAt: Date.now() })
    try {
      await saveToAccount(uid, state)
      return true
    } catch {
      return false
    }
  }, [uid])

  // Guardado automático mientras se juega, y también al cambiar de pestaña o cerrarla:
  // así el tiempo que estás fuera se cuenta desde que te vas de verdad.
  useEffect(() => {
    if (screen !== 'game') return
    const autoSave = async () => setStatus((await saveNow()) ? '' : SAVE_ERROR)
    const localTimer = setInterval(() => latestState.current && saveLocalCopy(uid, latestState.current), LOCAL_SAVE_MS)
    const cloudTimer = setInterval(autoSave, CLOUD_SAVE_MS)
    const onHide = () => document.visibilityState === 'hidden' && autoSave()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearInterval(localTimer)
      clearInterval(cloudTimer)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [screen, uid, saveNow])

  function startNewGame() {
    setPlanet({ ...DEFAULT_PLANET, seed: Math.floor(Math.random() * 1000000) })
    setCreature(DEFAULT_CREATURE)
    setScreen('planet')
  }

  function enterWorld(nextWorld, message) {
    latestState.current = null
    setWorld(nextWorld)
    setSimState(null)
    setStatus('')
    setWelcome(null)
    setSpeed(1)
    workerRef.current.postMessage(message)
    setScreen('game')
  }

  function createWorld() {
    const newWorld = {
      planet,
      species: { ...creature, name: creature.name.trim() },
      animals: PREDEFINED_ANIMALS,
    }
    enterWorld(newWorld, { type: 'new', world: newWorld })
  }

  function continueGame() {
    const { data, savedAt } = save
    enterWorld(
      { planet: data.planet, species: data.species, animals: data.animals },
      { type: 'load', state: data, awayMs: Date.now() - (savedAt ?? Date.now()) },
    )
  }

  async function handleSave() {
    setStatus((await saveNow()) ? 'Partida guardada.' : SAVE_ERROR)
  }

  async function moveOldSave() {
    setMenuError(null)
    try {
      await moveOldSaveToAccount(uid, oldSave)
      await findSaves()
    } catch {
      setMenuError('No se ha podido pasar la partida. Sigue en este navegador; vuelve a probar.')
    }
  }

  function keepAccountSave() {
    // Sin partida en la cuenta es solo un "ahora no": se vuelve a preguntar la próxima vez.
    if (save) localStorage.setItem(keptAccountKey(uid), '1')
    setOldSave(null)
  }

  // Lo que hace el jugador como dios se lo manda a la simulación.
  function handleAction(action) {
    workerRef.current.postMessage({ type: 'action', action })
  }

  // Al despedirse del chamán: lo que va a recordar de la conversación.
  function handleTalked(shamanId, words) {
    workerRef.current.postMessage({ type: 'talked', shamanId, words })
  }

  function handleCheat(cheat) {
    workerRef.current.postMessage({ type: 'cheat', cheat })
  }

  function changeSpeed(value) {
    setSpeed(value)
    workerRef.current.postMessage({ type: 'speed', speed: value })
  }

  async function goToMenu() {
    workerRef.current.postMessage({ type: 'stop' })
    setScreen('menu')
    setMenuError((await saveNow()) ? null : SAVE_ERROR)
  }

  return (
    <>
      {screen === 'menu' && (
        <MainMenu
          email={user.email}
          admin={admin}
          save={save}
          oldSave={oldSave}
          loadState={loadState}
          error={menuError}
          onRetry={() => {
            setLoadState('loading')
            findSaves()
          }}
          onNewGame={startNewGame}
          onContinue={continueGame}
          onMoveOldSave={moveOldSave}
          onKeepAccountSave={keepAccountSave}
          onLogOut={logOut}
        />
      )}
      {screen === 'planet' && (
        <PlanetEditor
          planet={planet}
          onChange={setPlanet}
          onBack={() => setScreen('menu')}
          onNext={() => setScreen('creature')}
        />
      )}
      {screen === 'creature' && (
        <CreatureEditor
          creature={creature}
          onChange={setCreature}
          onBack={() => setScreen('planet')}
          onNext={createWorld}
        />
      )}
      {screen === 'game' && world && (
        <GameScreen
          world={world}
          simState={simState}
          status={status}
          saveFailed={status === SAVE_ERROR}
          onSave={handleSave}
          onMenu={goToMenu}
          onAction={handleAction}
          onTalked={handleTalked}
          onCheat={admin ? handleCheat : null}
          speed={speed}
          onSpeed={changeSpeed}
          settings={settings}
          onSettings={onSettings}
          welcome={welcome}
          onCloseWelcome={() => setWelcome(null)}
        />
      )}
    </>
  )
}
