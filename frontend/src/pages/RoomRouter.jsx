import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ensureConnected } from '../lib/signalr.js'
import { getNickname, getSessionToken, setSessionToken } from '../lib/session.js'
import Lobby from './Lobby.jsx'
import GuessTheSong from './modes/GuessTheSong.jsx'
import WhoPickedIt from './modes/WhoPickedIt.jsx'
import MusicalConfessions from './modes/MusicalConfessions.jsx'
import GuessTheAlbum from './modes/GuessTheAlbum.jsx'
import JamSession from './modes/JamSession.jsx'
import RoomRecap from './RoomRecap.jsx'

const modeComponents = {
  GuessTheSong,
  WhoPickedIt,
  MusicalConfessions,
  GuessTheAlbum,
  JamSession,
}

export default function RoomRouter() {
  const { code } = useParams()
  const [room, setRoom] = useState(null)
  const [me, setMe] = useState(null)
  const [players, setPlayers] = useState([])
  const [gameState, setGameState] = useState('lobby') // lobby | playing | ended
  const [jamSession, setJamSession] = useState(null)
  const connRef = useRef(null)

  // Guards against React 18 StrictMode's dev-mode "mount → cleanup → mount"
  // double-invoke of this effect. Without this, every tab running `npm run
  // dev` would silently call JoinRoom twice on load, creating two player rows
  // per real person — and since the first of the two tends to win "earliest
  // joined" for picker selection, the picker id often belonged to a ghost row
  // no live client's `me` ever matched, leaving everyone stuck on the
  // non-picker view. Keyed by room code so a genuine navigation to a
  // different room still joins normally; refs don't survive a real unmount,
  // only StrictMode's synthetic one, so this doesn't block real re-joins either.
  //
  // Deliberately NOT a plain "cancelled" boolean set by this effect's own
  // cleanup — StrictMode calls that cleanup immediately, before the real join
  // even resolves, which would make the join discard its own results and
  // leave the page stuck on "Connecting…" forever. Comparing against this
  // ref's *current* value at the moment of resolution (rather than a snapshot
  // taken at mount) correctly survives the phantom cleanup while still
  // discarding genuinely stale results if the user navigates to a different
  // room while a slow join is in flight.
  const joinedForCodeRef = useRef(null)
  const cleanupRef = useRef(() => {})

  useEffect(() => {
    async function init() {
      if (joinedForCodeRef.current === code) return // already joined (or joining) this exact room
      joinedForCodeRef.current = code

      const conn = await ensureConnected()
      connRef.current = conn

      let reconnectHandlerActive = true

      // Automatic reconnect gets a brand new SignalR connection id, which the
      // server has no record of yet — without this, every hub call after a
      // reconnect (a dropped wifi blip, a backend restart, etc.) would silently
      // no-op since the server can't map the new connection back to a player.
      async function onReconnected() {
        if (!reconnectHandlerActive) return
        const tokenAfterReconnect = getSessionToken(code)
        if (tokenAfterReconnect) {
          await conn.invoke('RejoinRoom', code.toUpperCase(), tokenAfterReconnect)
        }
      }

      function onPlayerJoined(player) {
        setPlayers((prev) => [...prev.filter((p) => p.id !== player.id), player])
      }
      function onPlayerDisconnected(playerId) {
        setPlayers((prev) => prev.map((p) => (p.id === playerId ? { ...p, isConnected: false } : p)))
      }
      function onPlayerReconnected(playerId) {
        setPlayers((prev) => prev.map((p) => (p.id === playerId ? { ...p, isConnected: true } : p)))
      }
      function onHostChanged(playerId) {
        setRoom((prev) => (prev ? { ...prev, hostPlayerId: playerId } : prev))
        setMe((prevMe) => (prevMe ? { ...prevMe, isHost: prevMe.id === playerId } : prevMe))
        setPlayers((prev) => prev.map((p) => ({ ...p, isHost: p.id === playerId })))
      }
      function onGameStarted() {
        setGameState('playing')
      }
      function onGameEnded(finalScoreboard) {
        if (finalScoreboard) {
          setPlayers((prev) =>
            finalScoreboard.map((s) => ({ ...(prev.find((p) => p.id === s.id) || {}), ...s }))
          )
        }
        setGameState('ended')
      }
      function onGameReset(resetPlayers) {
        if (resetPlayers) setPlayers(resetPlayers)
        setGameState('lobby')
      }

      conn.onreconnected(onReconnected)
      conn.on('PlayerJoined', onPlayerJoined)
      conn.on('PlayerDisconnected', onPlayerDisconnected)
      conn.on('PlayerReconnected', onPlayerReconnected)
      conn.on('HostChanged', onHostChanged)
      conn.on('GameStarted', onGameStarted)
      conn.on('GameEnded', onGameEnded)
      conn.on('GameReset', onGameReset)

      cleanupRef.current = () => {
        conn.off('PlayerJoined', onPlayerJoined)
        conn.off('PlayerDisconnected', onPlayerDisconnected)
        conn.off('PlayerReconnected', onPlayerReconnected)
        conn.off('HostChanged', onHostChanged)
        conn.off('GameStarted', onGameStarted)
        conn.off('GameEnded', onGameEnded)
        conn.off('GameReset', onGameReset)
        // SignalR has no per-callback .off for onreconnected; this stops the
        // callback from doing anything once this room's listeners are torn down.
        reconnectHandlerActive = false
      }

      const token = getSessionToken(code)
      const nickname = getNickname()

      let result = null
      if (token) {
        result = await conn.invoke('RejoinRoom', code.toUpperCase(), token)
      }
      if (!result) {
        result = await conn.invoke('JoinRoom', code.toUpperCase(), nickname)
      }
      if (!result) return

      // Discard if the user has already navigated to a different room by the
      // time this resolves.
      if (joinedForCodeRef.current !== code) return

      setRoom(result.room)
      setMe(result.player)
      setPlayers(result.players || [result.player])
      setJamSession(result.jamSession || null)
      setSessionToken(result.room.code, result.player.sessionToken)
      setGameState(
        result.room.status === 'InProgress' ? 'playing' : result.room.status === 'Ended' ? 'ended' : 'lobby'
      )
    }

    init()
    return () => {
      cleanupRef.current()
      cleanupRef.current = () => {}
    }
  }, [code])

  if (!room || !me) {
    return <div className="min-h-screen flex items-center justify-center text-textMuted">Connecting…</div>
  }

  if (gameState === 'ended') {
    return <RoomRecap room={room} me={me} players={players} connection={connRef.current} />
  }

  if (gameState === 'lobby') {
    return <Lobby room={room} me={me} players={players} connection={connRef.current} />
  }

  const ModeComponent = modeComponents[room.mode]
  return (
    <ModeComponent
      room={room}
      me={me}
      players={players}
      connection={connRef.current}
      initialJamSession={jamSession}
    />
  )
}
