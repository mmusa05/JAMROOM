import { useEffect, useRef, useState } from 'react'
import ChatPanel from '../../components/ChatPanel.jsx'
import { searchYouTube } from '../../lib/api.js'

const ACCENT = '#0ea5e9' // sky-500 — Jam Session's own color, distinct from the four game modes

// Loads the YouTube IFrame API script exactly once per page, however many
// times this component mounts/unmounts.
let iframeApiPromise = null
function loadYouTubeIframeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (iframeApiPromise) return iframeApiPromise

  iframeApiPromise = new Promise((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.()
      resolve(window.YT)
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(script)
  })
  return iframeApiPromise
}

// SQLite stores DateTime without timezone info, so timestamps that come from
// a fresh DB read serialize without a trailing "Z" — and new Date() would
// parse those as LOCAL time, skewing sync by the viewer's whole UTC offset.
// All server timestamps here are UTC by construction, so force that reading.
function parseUtcDate(value) {
  if (typeof value === 'string' && !/(Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    return new Date(value + 'Z')
  }
  return new Date(value)
}

// Where "now" actually is in the current track, given the last known
// server-broadcast state — the same shared-clock idea the round timers use.
function computeLivePosition(playback) {
  if (!playback) return 0
  if (!playback.isPlaying) return playback.positionSeconds
  const elapsed = (Date.now() - parseUtcDate(playback.updatedAt).getTime()) / 1000
  return playback.positionSeconds + Math.max(0, elapsed)
}

export default function JamSession({ room, me, players, connection, initialJamSession }) {
  const [queue, setQueue] = useState(initialJamSession?.queue || [])
  const [current, setCurrent] = useState(initialJamSession?.current || null)
  const [playback, setPlayback] = useState(initialJamSession?.playback || null)
  const [messages, setMessages] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchConfigured, setSearchConfigured] = useState(true)
  const [searching, setSearching] = useState(false)
  const [copied, setCopied] = useState(false)

  function copyCode() {
    navigator.clipboard.writeText(room.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const playerRef = useRef(null) // the YT.Player instance
  const playerReadyRef = useRef(false)
  const currentVideoIdRef = useRef(null)
  const searchDebounce = useRef(null)

  // The YT.Player's onStateChange closure is created once at mount and never
  // recreated — reading `me.isHost` directly inside it would freeze whatever
  // the value was at mount time, silently breaking auto-advance for whoever
  // gets promoted by host migration mid-session. A ref always reads current.
  const isHostRef = useRef(me.isHost)
  useEffect(() => {
    isHostRef.current = me.isHost
  }, [me.isHost])

  // --- SignalR wiring ---
  useEffect(() => {
    function onQueueUpdated(state) {
      setQueue(state.queue)
      setCurrent(state.current)
      setPlayback(state.playback)
    }
    function onPlaybackStateChanged(state) {
      setPlayback(state)
    }
    function onChat(msg) {
      setMessages((prev) => [...prev, msg])
    }

    connection.on('QueueUpdated', onQueueUpdated)
    connection.on('PlaybackStateChanged', onPlaybackStateChanged)
    connection.on('ChatMessageReceived', onChat)

    return () => {
      connection.off('QueueUpdated', onQueueUpdated)
      connection.off('PlaybackStateChanged', onPlaybackStateChanged)
      connection.off('ChatMessageReceived', onChat)
    }
  }, [connection])

  // --- YouTube player lifecycle ---
  useEffect(() => {
    let cancelled = false
    loadYouTubeIframeApi().then((YT) => {
      if (cancelled) return
      playerRef.current = new YT.Player('jam-session-player', {
        height: '100%',
        width: '100%',
        playerVars: { playsinline: 1 },
        events: {
          onReady: () => {
            playerReadyRef.current = true
          },
          onStateChange: (e) => {
            // Only the host's own player drives auto-advance — everyone else's
            // player is purely a receiver, synced from broadcasts, never a
            // source of truth. Avoids every client racing to skip at once.
            if (isHostRef.current && e.data === YT.PlayerState.ENDED) {
              connection.invoke('SkipNext', room.code)
            }
          },
        },
      })
    })
    return () => {
      cancelled = true
      playerRef.current?.destroy?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --- Sync the player to whatever the server says is true ---
  useEffect(() => {
    const player = playerRef.current
    if (!player || !playerReadyRef.current) return

    if (!current) {
      currentVideoIdRef.current = null
      return
    }

    const targetSeconds = computeLivePosition(playback)

    if (currentVideoIdRef.current !== current.videoId) {
      currentVideoIdRef.current = current.videoId
      player.loadVideoById(current.videoId, targetSeconds)
      if (!playback?.isPlaying) player.pauseVideo()
      return
    }

    // Only correct drift beyond ~1.5s — constantly reseeking on every tiny
    // update would itself sound like stuttering.
    const actual = player.getCurrentTime?.() ?? 0
    if (Math.abs(actual - targetSeconds) > 1.5) {
      player.seekTo(targetSeconds, true)
    }
    if (playback?.isPlaying) player.playVideo()
    else player.pauseVideo()
  }, [current, playback])

  async function addToQueue(video) {
    await connection.invoke(
      'AddToQueue', room.code, video.videoId, video.title, video.channelTitle, video.thumbnailUrl
    )
    setSearchQuery('')
    setSearchResults([])
  }

  async function removeFromQueue(id) {
    await connection.invoke('RemoveFromQueue', room.code, id)
  }

  async function togglePlay() {
    const player = playerRef.current
    if (!player) return
    const nowPlaying = !playback?.isPlaying
    await connection.invoke('PlayPause', room.code, nowPlaying, player.getCurrentTime?.() ?? 0)
  }

  async function skip() {
    await connection.invoke('SkipNext', room.code)
  }

  async function sendChat(text) {
    await connection.invoke('SendChatMessage', room.code, null, text, 'Chat')
  }

  function onSearchChange(value) {
    setSearchQuery(value)
    clearTimeout(searchDebounce.current)
    if (value.trim().length < 2) {
      setSearchResults([])
      return
    }
    searchDebounce.current = setTimeout(async () => {
      setSearching(true)
      const { configured, results } = await searchYouTube(value)
      setSearchConfigured(configured)
      setSearchResults(results)
      setSearching(false)
    }, 400)
  }

  return (
    <div className="min-h-screen px-6 py-10" style={{ background: '#0F0D0B' }}>
      <div className="max-w-7xl mx-auto w-full grid md:grid-cols-[280px_1fr_340px] gap-6 items-stretch">

        {/* Left: Queue */}
        <div
          className="border-4 p-4 flex flex-col h-full min-h-[480px] font-mono"
          style={{ borderColor: ACCENT, boxShadow: `6px 6px 0px ${ACCENT}` }}
        >
          <span className="text-[10px] uppercase font-mono tracking-widest font-bold block mb-3" style={{ color: ACCENT }}>
            Up Next
          </span>
          <div className="flex-1 overflow-y-auto space-y-2">
            {queue.length === 0 && (
              <p className="text-textFaint text-sm">Queue's empty — search for something in the middle panel.</p>
            )}
            {queue.map((item) => (
              <div key={item.id} className="flex items-center gap-2 border-2 border-white/20 p-2">
                {item.thumbnailUrl && (
                  <img src={item.thumbnailUrl} alt="" className="w-10 h-10 object-cover shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-white truncate">{item.title}</p>
                  <p className="text-[10px] text-textFaint truncate">added by {item.addedByNickname}</p>
                </div>
                {(item.addedByPlayerId === me.id || me.isHost) && (
                  <button
                    onClick={() => removeFromQueue(item.id)}
                    className="text-textFaint hover:text-white shrink-0 px-1"
                    title="Remove"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Center: Player + Search */}
        <div
          className="border-4 bg-transparent p-6 flex flex-col h-full min-h-[480px]"
          style={{ borderColor: ACCENT, boxShadow: `6px 6px 0px ${ACCENT}` }}
        >
          <div className="flex items-center justify-between border-b-4 pb-4 mb-6" style={{ borderColor: `${ACCENT}4D` }}>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-mono tracking-widest font-bold block mb-0.5" style={{ color: ACCENT }}>
                Jam Session
              </span>
              <h2 className="font-mono text-2xl md:text-3xl font-black text-white uppercase select-none truncate">
                {current ? current.title : 'Nothing playing'}
              </h2>
              {current && <p className="text-xs text-textFaint mt-1 truncate">{current.channelTitle}</p>}
            </div>
            <button
              onClick={copyCode}
              className="shrink-0 ml-4 border-4 px-4 py-2 font-mono text-center cursor-pointer hover:scale-105 active:scale-95 transition-transform"
              style={{ borderColor: ACCENT, boxShadow: `3px 3px 0px ${ACCENT}` }}
              title="Copy room code — friends can join mid-session with it"
            >
              <span className="block text-[9px] uppercase tracking-widest font-bold text-textFaint">
                {copied ? 'Copied!' : 'Invite Code'}
              </span>
              <span className="block text-lg font-black tracking-[0.2em]" style={{ color: ACCENT }}>
                {room.code}
              </span>
            </button>
          </div>

          <div className="w-full aspect-video bg-black border-2 border-white/20 mb-4">
            <div id="jam-session-player" className="w-full h-full" />
          </div>

          {me.isHost ? (
            <div className="flex items-center gap-3 mb-6">
              <button
                onClick={togglePlay}
                disabled={!current}
                className="border-4 px-6 py-2 font-mono font-bold uppercase disabled:opacity-40"
                style={{ borderColor: ACCENT, color: ACCENT, boxShadow: `3px 3px 0px ${ACCENT}` }}
              >
                {playback?.isPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                onClick={skip}
                disabled={queue.length === 0 && !current}
                className="border-4 border-white/30 text-white px-6 py-2 font-mono font-bold uppercase disabled:opacity-40"
              >
                Skip
              </button>
            </div>
          ) : (
            <p className="text-textFaint text-xs font-mono uppercase mb-6">Host controls playback</p>
          )}

          <div className="flex-1 flex flex-col min-h-0">
            <span className="text-[10px] uppercase font-mono tracking-widest font-bold mb-2" style={{ color: ACCENT }}>
              Add a song
            </span>
            <input
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search YouTube for a song…"
              className="bg-transparent border-2 border-white/30 px-3 py-2 text-white font-mono text-sm mb-3 focus:outline-none"
              style={{ borderColor: searchQuery ? ACCENT : undefined }}
            />
            {!searchConfigured && (
              <p className="text-rose text-xs font-mono">
                YouTube search isn't set up on this server yet (missing API key).
              </p>
            )}
            <div className="flex-1 overflow-y-auto space-y-2">
              {searching && <p className="text-textFaint text-xs">Searching…</p>}
              {searchResults.map((video) => (
                <button
                  key={video.videoId}
                  onClick={() => addToQueue(video)}
                  className="w-full flex items-center gap-2 border-2 border-white/20 p-2 text-left hover:border-white/50"
                >
                  {video.thumbnailUrl && (
                    <img src={video.thumbnailUrl} alt="" className="w-10 h-10 object-cover shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs text-white truncate">{video.title}</p>
                    <p className="text-[10px] text-textFaint truncate">{video.channelTitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Chat */}
        <div className="flex flex-col h-full">
          <ChatPanel messages={messages} onSend={sendChat} placeholder="Chat with the room…" className="h-full" />
        </div>
      </div>
    </div>
  )
}
