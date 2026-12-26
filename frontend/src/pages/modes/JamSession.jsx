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
  const [skipVoteCount, setSkipVoteCount] = useState(initialJamSession?.current?.skipVoteCount || 0)
  const [skipVoteThreshold, setSkipVoteThreshold] = useState(initialJamSession?.current?.skipVoteThreshold || 0)
  const [hasVotedSkip, setHasVotedSkip] = useState(false)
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
  const searchRequestId = useRef(0)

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
      setSkipVoteCount(state.current?.skipVoteCount || 0)
      setSkipVoteThreshold(state.current?.skipVoteThreshold || 0)
      setHasVotedSkip(false)
    }
    function onPlaybackStateChanged(state) {
      setPlayback(state)
    }
    function onChat(msg) {
      setMessages((prev) => [...prev, msg])
    }
    function onSkipVoteUpdated(queueItemId, count, threshold) {
      setSkipVoteCount(count)
      setSkipVoteThreshold(threshold)
    }

    connection.on('QueueUpdated', onQueueUpdated)
    connection.on('PlaybackStateChanged', onPlaybackStateChanged)
    connection.on('ChatMessageReceived', onChat)
    connection.on('SkipVoteUpdated', onSkipVoteUpdated)

    return () => {
      connection.off('QueueUpdated', onQueueUpdated)
      connection.off('PlaybackStateChanged', onPlaybackStateChanged)
      connection.off('ChatMessageReceived', onChat)
      connection.off('SkipVoteUpdated', onSkipVoteUpdated)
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
        playerVars: { playsinline: 1, controls: 0, disablekb: 1 },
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

  async function moveQueueItem(id, moveUp) {
    await connection.invoke('MoveQueueItem', room.code, id, moveUp)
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

  async function voteSkip() {
    if (!current || hasVotedSkip) return
    setHasVotedSkip(true)
    await connection.invoke('VoteSkip', room.code, current.id)
  }

  async function sendChat(text) {
    await connection.invoke('SendChatMessage', room.code, null, text, 'Chat')
  }

  async function runSearch(rawQuery) {
    const trimmed = rawQuery.trim()
    const requestId = ++searchRequestId.current
    if (trimmed.length < 2) {
      setSearchResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    const { configured, results } = await searchYouTube(trimmed)
    if (requestId !== searchRequestId.current) return
    setSearchConfigured(configured)
    setSearchResults(results)
    setSearching(false)
  }

  function onSearchChange(value) {
    setSearchQuery(value)
    clearTimeout(searchDebounce.current)
    if (value.trim().length < 2) {
      searchRequestId.current++
      setSearchResults([])
      setSearching(false)
      return
    }
    searchDebounce.current = setTimeout(() => {
      runSearch(value)
    }, 400)
  }

  async function onSearchSubmit(e) {
    e.preventDefault()
    clearTimeout(searchDebounce.current)
    await runSearch(searchQuery)
  }

  const queuePanel = (
    <div
      className="border-4 p-4 flex flex-col h-full font-mono"
      style={{ borderColor: ACCENT, boxShadow: `6px 6px 0px ${ACCENT}` }}
    >
      <span className="text-[10px] uppercase font-mono tracking-widest font-bold block mb-3" style={{ color: ACCENT }}>
        Up Next
      </span>
      <div className="flex-1 overflow-y-auto space-y-2">
        {queue.length === 0 && (
          <p className="text-textFaint text-sm">Queue's empty — search for something in the middle panel.</p>
        )}
        {queue.map((item, index) => (
          <div key={item.id} className="flex items-center gap-2 border-2 border-white/20 p-2">
            {item.thumbnailUrl && (
              <img src={item.thumbnailUrl} alt="" className="w-10 h-10 object-cover shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-white truncate">{item.title}</p>
              <p className="text-[10px] text-textFaint truncate">added by {item.addedByNickname}</p>
            </div>
            {me.isHost && (
              <div className="flex flex-col shrink-0">
                <button
                  onClick={() => moveQueueItem(item.id, true)}
                  disabled={index === 0}
                  className="text-textFaint hover:text-white disabled:opacity-30 disabled:hover:text-textFaint leading-none px-1"
                  title="Move up"
                >
                  ▲
                </button>
                <button
                  onClick={() => moveQueueItem(item.id, false)}
                  disabled={index === queue.length - 1}
                  className="text-textFaint hover:text-white disabled:opacity-30 disabled:hover:text-textFaint leading-none px-1"
                  title="Move down"
                >
                  ▼
                </button>
              </div>
            )}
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

      <div className="border-t-2 border-white/20 pt-3 mt-3 shrink-0">
        <span
          className="text-[10px] uppercase font-mono tracking-widest font-bold flex items-center gap-1.5 mb-2"
          style={{ color: ACCENT }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          In the Room ({players.filter((p) => p.isConnected !== false).length})
        </span>
        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
          {players.map((p) => {
            const connected = p.isConnected !== false
            const isMe = p.id === me.id
            return (
              <div
                key={p.id}
                className={`flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-mono ${
                  connected ? 'border-white/25 text-white' : 'border-white/10 text-textFaint opacity-60'
                }`}
                style={isMe ? { borderColor: ACCENT } : undefined}
                title={connected ? p.nickname : `${p.nickname} (disconnected)`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    connected ? 'bg-emerald-400' : 'bg-white/30'
                  }`}
                />
                <span className="truncate max-w-[110px]">{p.nickname}</span>
                {p.isHost && (
                  <span className="text-[9px] font-bold uppercase" style={{ color: ACCENT }}>
                    Host
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )

  const chatPanel = <ChatPanel messages={messages} onSend={sendChat} placeholder="Chat with the room…" className="h-full" />

  const playerPanel = (
    <>
      <div className="flex items-center justify-between border-b-4 pb-3 md:pb-4 mb-4 md:mb-6" style={{ borderColor: `${ACCENT}4D` }}>
        <div className="min-w-0">
          <span className="text-[10px] uppercase font-mono tracking-widest font-bold block mb-0.5" style={{ color: ACCENT }}>
            Jam Session
          </span>
          <h2 className="font-mono text-lg md:text-2xl lg:text-3xl font-black text-white uppercase select-none truncate">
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

      {/* Fixed height, not aspect-ratio based — the box's own shape never
          changes based on what's currently playing. The YouTube iframe
          (width/height 100%) letterboxes any video whose native aspect ratio
          doesn't match this box, including vertical/shorts-style uploads. */}
      <div className="relative w-full h-[320px] md:h-[440px] shrink-0 bg-black border-2 border-white/20 mb-4 overflow-hidden [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0">
        <div id="jam-session-player" className="w-full h-full" />
      </div>

      {me.isHost ? (
        <div className="flex items-center gap-3 mb-4 md:mb-6">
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
        <div className="flex items-center gap-3 mb-4 md:mb-6">
          <button
            onClick={voteSkip}
            disabled={!current || hasVotedSkip}
            className="border-4 border-white/30 text-white px-6 py-2 font-mono font-bold uppercase disabled:opacity-40"
          >
            {hasVotedSkip ? 'Vote Cast' : 'Vote Skip'} ({skipVoteCount}/{skipVoteThreshold || '—'})
          </button>
        </div>
      )}

<div className="relative">
        <span className="text-[10px] uppercase font-mono tracking-widest font-bold mb-2 block" style={{ color: ACCENT }}>
          Add a song
        </span>
        <form onSubmit={onSearchSubmit}>
          <input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search YouTube for a song…"
            className="w-full bg-transparent border-2 border-white/30 px-3 py-2 text-white font-mono text-sm focus:outline-none"
            style={{ borderColor: searchQuery ? ACCENT : undefined }}
          />
        </form>
        {!searchConfigured && (
          <p className="text-rose text-xs font-mono mt-2">
            YouTube search isn't set up on this server yet (missing API key).
          </p>
        )}

        {(searching || searchResults.length > 0) && (
          <div
            className="absolute top-full left-0 right-0 mt-2 max-h-64 overflow-y-auto space-y-2 border-2 bg-[#0F0D0B] p-2 z-20"
            style={{ borderColor: ACCENT }}
          >
            {searching && <p className="text-textFaint text-xs px-1">Searching…</p>}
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
        )}
      </div>
    </>
  )

  return (
    <div className="min-h-screen md:h-screen px-4 md:px-6 py-4 md:py-10" style={{ background: '#0F0D0B' }}>
      {/* One shared tree, not two separate mobile/desktop copies — the YouTube
          player mounts by DOM id (document.getElementById), so its container
          can only exist in ONE place at a time. Duplicating it the way the
          other panels are duplicated would leave two elements with the same
          id in the DOM at once, and the player could end up mounted inside
          the hidden one. Queue and chat have no such id, so they're fine to
          duplicate the simpler way. Order utilities handle the reflow instead. */}
      <div className="max-w-7xl mx-auto w-full flex flex-col md:grid md:grid-cols-[280px_minmax(0,1fr)_340px] gap-6 md:items-stretch h-[calc(100dvh-2rem)] md:h-full md:min-h-0">
        <div className="hidden md:flex md:flex-col md:h-full md:min-h-0 md:min-w-0">{queuePanel}</div>

        <div
          className="border-4 bg-transparent p-4 md:p-6 flex flex-col flex-[3] md:flex-none min-h-0 min-w-0 md:min-h-[480px] md:h-full"
          style={{ borderColor: ACCENT, boxShadow: `6px 6px 0px ${ACCENT}` }}
        >
          {playerPanel}
        </div>

        <div className="hidden md:flex md:flex-col md:h-full md:min-h-0 md:min-w-0">{chatPanel}</div>

        {/* Mobile-only: queue + chat split across the bottom row */}
        <div className="md:hidden flex-[2] min-h-0 grid grid-cols-2 gap-3">
          <div className="min-h-0 overflow-hidden">{queuePanel}</div>
          <div className="min-h-0 overflow-hidden">{chatPanel}</div>
        </div>
      </div>
    </div>
  )
}
