import { useEffect, useState, useRef } from 'react'
import SongSearchPicker from '../../components/SongSearchPicker.jsx'
import BlurReveal from '../../components/BlurReveal.jsx'
import ChatPanel from '../../components/ChatPanel.jsx'
import Scoreboard from '../../components/Scoreboard.jsx'
import MusicalDoodlesBackground from '../../components/MusicalDoodlesBackground.jsx'
import RoomCodeBadge from '../../components/RoomCodeBadge.jsx'

export default function GuessTheSong({ room, me, players, connection }) {
  const [phase, setPhase] = useState('awaitingPick') // awaitingPick | picking | playing | revealed
  const [pickerId, setPickerId] = useState(null)
  const [pickRemaining, setPickRemaining] = useState(null)
  const [round, setRound] = useState(null)
  const [blurPercent, setBlurPercent] = useState(100)
  const [remaining, setRemaining] = useState(room.timerSecondsPerRound)
  const [messages, setMessages] = useState([])
  const [scoreboard, setScoreboard] = useState(players.map((p) => ({ id: p.id, nickname: p.nickname, score: p.score, isHost: p.isHost, isConnected: p.isConnected })))
  const [revealInfo, setRevealInfo] = useState(null)
  const [hoveredButton, setHoveredButton] = useState(null)

  // The scoreboard only otherwise refreshes on ScoresUpdated (a scoring
  // event) — without this, host migration and disconnects would sit
  // invisible on screen until something else happened to trigger a repaint.
  useEffect(() => {
    setScoreboard((prev) =>
      prev.map((s) => {
        const live = players.find((p) => p.id === s.id)
        return live ? { ...s, isHost: live.isHost, isConnected: live.isConnected } : s
      })
    )
  }, [players])

  // Custom Audio Player State
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const audioRef = useRef(null)

  const isPicker = pickerId === me.id
  const activePickerName = players.find(p => p.id === pickerId)?.nickname || 'Someone'

  useEffect(() => {
    function onAwaitingPick(pid) {
      setPickerId(pid)
      setPhase(pid === me.id ? 'picking' : 'awaitingPick')
      setRevealInfo(null)
      setPickRemaining(null)
    }
    function onPickTimerTick(secondsLeft) {
      setPickRemaining(secondsLeft)
    }
    function onPlayerSkippedTurn(data) {
      setMessages((prev) => [
        ...prev,
        { id: `skip-${Date.now()}`, type: 'System', playerNickname: 'System', text: `${data.nickname} ran out of time and lost their turn to pick.` },
      ])
    }
    function onRoundStarted(data) {
      setRound(data)
      setPhase('playing')
      setBlurPercent(100)
      setRemaining(data.timerSeconds)
      setPickRemaining(null)
    }
    function onTick(data) {
      setRound((prevRound) => {
        if (prevRound && data.roundId === prevRound.roundId) {
          setRemaining(data.remainingSeconds)
          setBlurPercent(data.blurPercent)
        }
        return prevRound
      })
    }
    function onRevealed(data) {
      setRevealInfo(data)
      setPhase('revealed')
    }
    function onChat(msg) {
      setMessages((prev) => [...prev, msg])
    }
    function onScores(scores) {
      setScoreboard(scores)
    }

    connection.on('AwaitingPick', onAwaitingPick)
    connection.on('PickTimerTick', onPickTimerTick)
    connection.on('PlayerSkippedTurn', onPlayerSkippedTurn)
    connection.on('RoundStarted', onRoundStarted)
    connection.on('RoundTimerTick', onTick)
    connection.on('RoundRevealed', onRevealed)
    connection.on('ChatMessageReceived', onChat)
    connection.on('ScoresUpdated', onScores)

    // Listeners are registered now — safe to ask what's currently happening.
    // Without this, a broadcast sent before this component existed (very
    // commonly AwaitingPick, since it fires the instant the game starts,
    // often before React has finished mounting this screen) is just gone.
    connection.invoke('RequestRoomState', room.code)

    return () => {
      connection.off('AwaitingPick', onAwaitingPick)
      connection.off('PickTimerTick', onPickTimerTick)
      connection.off('PlayerSkippedTurn', onPlayerSkippedTurn)
      connection.off('RoundStarted', onRoundStarted)
      connection.off('RoundTimerTick', onTick)
      connection.off('RoundRevealed', onRevealed)
      connection.off('ChatMessageReceived', onChat)
      connection.off('ScoresUpdated', onScores)
    }
  }, [connection, me.id])

  // Sync audio source
  useEffect(() => {
    if (audioRef.current) {
      if (round?.previewUrl && phase === 'playing') {
        audioRef.current.play().then(() => {
          setIsPlaying(true)
        }).catch(() => {
          setIsPlaying(false)
        })
      } else {
        audioRef.current.pause()
        setIsPlaying(false)
      }
    }
  }, [round?.previewUrl, phase])

  function togglePlay() {
    if (!audioRef.current) return
    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      audioRef.current.play().then(() => {
        setIsPlaying(true)
      }).catch(() => {})
    }
  }

  async function pickSong(track) {
    await connection.invoke('PickSong', room.code, track.trackId, track.title, track.artist, track.albumArtUrl, track.previewUrl)
  }

  async function sendHint(text) {
    await connection.invoke('SendChatMessage', room.code, round?.roundId ?? null, text, 'Hint')
  }

  async function sendGuess(text) {
    const type = phase === 'revealed' ? 'Chat' : 'Guess'
    await connection.invoke('SendChatMessage', room.code, round?.roundId, text, type)
  }

  async function nextRound() {
    await connection.invoke('NextRound', room.code)
  }

  const leaderboardPanel = <Scoreboard players={scoreboard} />

  const chatPanel = (
    <ChatPanel
      messages={messages}
      onSend={phase === 'revealed' ? sendGuess : isPicker ? sendHint : sendGuess}
      mode={phase === 'revealed' ? 'Chat' : phase === 'playing' ? (isPicker ? 'Hint' : 'Guess') : 'Chat'}
      placeholder={phase === 'revealed' ? 'Discuss the track...' : phase === 'playing' ? (isPicker ? 'Type a hint for the room...' : 'Submit your guess here...') : 'Chat with the room...'}
      className="h-full"
    />
  )

  const mainStagePanel = (
    <>
      <div className="flex items-center justify-between border-b-4 border-amber-500/30 pb-3 md:pb-4 mb-4 md:mb-6">
        <div>
          <span className="text-[10px] uppercase font-mono tracking-widest text-amber-500 font-bold block mb-0.5">Mode Active</span>
          <h2 className="font-mono text-xl md:text-3xl font-black text-white uppercase select-none">Guess the Song</h2>
        </div>

        <div className="flex items-center gap-3">
          <RoomCodeBadge code={room.code} color="#f59e0b" />
          {phase === 'playing' && (
            <div className="flex items-center gap-2 border-4 border-amber-500 px-4 py-2 font-mono font-bold tracking-wide" style={{ boxShadow: '3px 3px 0px #f59e0b' }}>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
              <span className="text-amber-400">{remaining}s left</span>
            </div>
          )}
          {(phase === 'awaitingPick' || phase === 'picking') && pickRemaining !== null && (
            <div className="flex items-center gap-2 border-4 border-amber-500 px-4 py-2 font-mono font-bold tracking-wide" style={{ boxShadow: '3px 3px 0px #f59e0b' }}>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
              <span className="text-amber-400">{pickRemaining}s to pick</span>
            </div>
          )}
        </div>
      </div>

      {/* Phase: Awaiting Pick */}
      {phase === 'awaitingPick' && (
        <div className="text-center py-10 md:py-20 flex flex-col items-center justify-center gap-4 border-4 border-white/20 bg-transparent font-mono uppercase">
          <div className="w-14 h-14 border-4 border-white/20 flex items-center justify-center text-xl animate-bounce">
            ⏳
          </div>
          <p className="text-textMuted max-w-sm">
            Waiting for <span className="text-amber-400 font-bold">{activePickerName}</span> to choose the mystery track...
          </p>
        </div>
      )}

      {/* Phase: Picking */}
      {phase === 'picking' && (
        <div className="space-y-4">
          <div className="border-4 border-amber-500 bg-amber-500/10 p-4 text-amber-400 text-sm font-bold mb-4 text-center font-mono uppercase">
            🎵 You are the picker! Choose a song from the library — you've got 1 minute or you'll lose your turn.
          </div>
          <SongSearchPicker onPick={pickSong} buttonLabel="Choose Track to Play" />
        </div>
      )}

      {/* Phase: Playing or Revealed */}
      {(phase === 'playing' || phase === 'revealed') && (
        <div className="flex flex-col items-center py-3 md:py-6">
          <BlurReveal
            albumArtUrl={phase === 'revealed' ? revealInfo?.albumArtUrl : round?.albumArtUrl}
            blurPercent={phase === 'revealed' ? 0 : blurPercent}
            size={280}
          />

          {/* Custom Audio Player UI */}
          {phase === 'playing' && round?.previewUrl && (
            <div className="w-full max-w-sm mt-6 md:mt-8 border-4 border-amber-500 bg-transparent p-4 flex flex-col gap-3 font-mono" style={{ boxShadow: '4px 4px 0px #f59e0b' }}>
              <div className="flex items-center gap-4">
                {/* Play/Pause Button */}
                <button 
                  onClick={togglePlay}
                  className="w-12 h-12 border-4 border-amber-500 bg-transparent text-amber-500 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
                >
                  {isPlaying ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5 pl-0.5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>
                
                {/* Visualizer simulated waves */}
                <div className="flex-1 flex items-end gap-1 h-6">
                  <span className={`w-1.5 bg-amber-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-1' : 'h-1.5'}`} />
                  <span className={`w-1.5 bg-amber-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-2' : 'h-1'}`} />
                  <span className={`w-1.5 bg-amber-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-3' : 'h-2'}`} />
                  <span className={`w-1.5 bg-amber-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-4' : 'h-1.5'}`} />
                  <span className={`w-1.5 bg-amber-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-2' : 'h-1'}`} />
                </div>
              </div>

              {/* Progress Bar */}
              <div className="flex items-center gap-3 text-xs text-textMuted font-mono">
                <span>0:{Math.floor(currentTime).toString().padStart(2, '0')}</span>
                <div className="flex-1 h-3 border-2 border-white bg-transparent overflow-hidden">
                  <div 
                    className="h-full bg-amber-500 transition-all duration-100" 
                    style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
                  />
                </div>
                <span>0:{Math.floor(duration || 30).toString().padStart(2, '0')}</span>
              </div>
            </div>
          )}

          {/* Reveal details */}
          {phase === 'revealed' && (
            <div className="mt-6 md:mt-8 text-center border-4 border-amber-500 p-4 md:p-6 w-full max-w-md font-mono" style={{ boxShadow: '4px 4px 0px #f59e0b' }}>
              <span className="text-[10px] uppercase tracking-widest text-amber-500 font-bold block mb-2">Unmasked Track</span>
              <p className="text-xl md:text-2xl font-black text-white uppercase">{revealInfo?.songTitle}</p>
              <p className="text-textMuted text-sm font-bold mt-1 uppercase">{revealInfo?.artistName}</p>
              
              {me.isHost && (
                <button 
                  onClick={nextRound} 
                  onMouseEnter={() => setHoveredButton('next')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="mt-6 border-4 border-amber-500 hover:border-white hover:text-white bg-transparent text-amber-500 font-black px-8 py-3 transition-colors cursor-pointer text-sm font-mono uppercase tracking-wider"
                >
                  Next Round
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  )

  return (
    <div className="min-h-screen md:h-screen px-4 py-4 md:py-8 bg-[#050000] text-text relative overflow-hidden flex flex-col justify-center">
      <MusicalDoodlesBackground />

      {/* Mode Ambient Light */}
      <div className="absolute w-96 h-96 rounded-full bg-amber-500/10 blur-[100px] top-10 left-10 pointer-events-none" />

      {/* Hidden native audio tag */}
      {round?.previewUrl && phase === 'playing' && (
        <audio
          ref={audioRef}
          src={round.previewUrl}
          className="hidden"
          autoPlay
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.target.duration)}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Desktop: side-by-side three columns, unchanged from before */}
      <div className="hidden md:grid md:h-full md:min-h-0 max-w-7xl mx-auto w-full relative z-10 grid-cols-[280px_1fr_340px] gap-6 items-stretch">
        <div className="flex flex-col h-full min-h-0">{leaderboardPanel}</div>

        <div 
          className="border-4 border-amber-500 bg-transparent p-6 animate-fade-in-up flex flex-col justify-between h-full min-h-[480px]"
          style={{ boxShadow: '6px 6px 0px #f59e0b' }}
        >
          <div>{mainStagePanel}</div>
        </div>

        <div className="flex flex-col h-full min-h-0">{chatPanel}</div>
      </div>

      {/* Mobile: game on top, leaderboard + chat split across the bottom —
          the whole thing fits one viewport height so nobody has to scroll
          past the game to reach chat or the leaderboard. */}
      <div className="md:hidden relative z-10 flex flex-col h-[calc(100dvh-2rem)] gap-3">
        <div
          className="border-4 border-amber-500 bg-transparent p-4 flex-[3] min-h-0 overflow-y-auto"
          style={{ boxShadow: '6px 6px 0px #f59e0b' }}
        >
          {mainStagePanel}
        </div>
        <div className="flex-[2] min-h-0 grid grid-cols-2 gap-3">
          <div className="min-h-0 overflow-hidden">{leaderboardPanel}</div>
          <div className="min-h-0 overflow-hidden">{chatPanel}</div>
        </div>
      </div>
    </div>
  )
}
