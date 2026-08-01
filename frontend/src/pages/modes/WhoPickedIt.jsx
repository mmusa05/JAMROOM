import { useEffect, useState, useRef } from 'react'
import SongSearchPicker from '../../components/SongSearchPicker.jsx'
import ChatPanel from '../../components/ChatPanel.jsx'
import Scoreboard from '../../components/Scoreboard.jsx'
import FloatingAlbums from '../../components/FloatingAlbums.jsx'
import RoomCodeBadge from '../../components/RoomCodeBadge.jsx'

export default function WhoPickedIt({ room, me, players, connection }) {
  const [phase, setPhase] = useState('submitting') // submitting | voting | revealed
  const [submitted, setSubmitted] = useState(0)
  const [needed, setNeeded] = useState(players.length)
  const [poolRemaining, setPoolRemaining] = useState(null)
  const [round, setRound] = useState(null)
  const [myVote, setMyVote] = useState(null)
  const [revealInfo, setRevealInfo] = useState(null)
  const [messages, setMessages] = useState([])
  const [scoreboard, setScoreboard] = useState(players.map((p) => ({ id: p.id, nickname: p.nickname, score: p.score, isHost: p.isHost, isConnected: p.isConnected })))
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [remaining, setRemaining] = useState(null)
  const [hoveredButton, setHoveredButton] = useState(null)

  useEffect(() => {
    setScoreboard((prev) =>
      prev.map((s) => {
        const live = players.find((p) => p.id === s.id)
        return live ? { ...s, isHost: live.isHost, isConnected: live.isConnected } : s
      })
    )
  }, [players])

  // The person whose song is up this round can't vote on their own submission.
  const isSubmitter = round?.submittedByPlayerId === me.id

  // Custom Audio Player State
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const audioRef = useRef(null)

  useEffect(() => {
    function onPool(data) {
      setSubmitted(data.submitted)
      setNeeded(data.needed)
    }
    function onPoolTimerTick(remaining) {
      setPoolRemaining(remaining)
    }
    function onRoundStarted(data) {
      setRound(data)
      setPhase('voting')
      setMyVote(null)
      setRevealInfo(null)
      setRemaining(data.timerSeconds)
      setPoolRemaining(null)
    }
    function onTick(data) {
      setRound((prevRound) => {
        if (prevRound && data.roundId === prevRound.roundId) {
          setRemaining(data.remainingSeconds)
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

    connection.on('PoolUpdated', onPool)
    connection.on('PoolTimerTick', onPoolTimerTick)
    connection.on('RoundStarted', onRoundStarted)
    connection.on('RoundTimerTick', onTick)
    connection.on('WhoPickedItRevealed', onRevealed)
    connection.on('ChatMessageReceived', onChat)
    connection.on('ScoresUpdated', onScores)

    connection.invoke('RequestRoomState', room.code)

    return () => {
      connection.off('PoolUpdated', onPool)
      connection.off('PoolTimerTick', onPoolTimerTick)
      connection.off('RoundStarted', onRoundStarted)
      connection.off('RoundTimerTick', onTick)
      connection.off('WhoPickedItRevealed', onRevealed)
      connection.off('ChatMessageReceived', onChat)
      connection.off('ScoresUpdated', onScores)
    }
  }, [connection])

  // Sync audio source
  useEffect(() => {
    if (audioRef.current) {
      if (round?.previewUrl && (phase === 'voting' || phase === 'revealed')) {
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

  async function submitSong(track) {
    await connection.invoke('SubmitPooledSong', room.code, track.trackId, track.title, track.artist, track.albumArtUrl, track.previewUrl)
    setHasSubmitted(true)
  }

  async function vote(playerId) {
    setMyVote(playerId)
    await connection.invoke('SubmitVote', room.code, round.roundId, playerId)
  }

  async function nextRound() {
    await connection.invoke('NextRound', room.code)
  }

  const leaderboardPanel = <Scoreboard players={scoreboard} />

  const chatPanel = (phase === 'voting' || phase === 'submitting' || phase === 'revealed') ? (
    <ChatPanel
      messages={messages}
      onSend={(t) => connection.invoke('SendChatMessage', room.code, round?.roundId ?? null, t, 'Chat')}
      placeholder="Message the lounge..."
      className="h-full"
    />
  ) : null

  const mainStagePanel = (
    <>
      <div className="flex items-center justify-between border-b-4 border-violet-500/30 pb-3 md:pb-4 mb-4 md:mb-6">
        <div>
          <span className="text-[10px] uppercase font-mono tracking-widest text-accent font-bold block mb-0.5">Mode Active</span>
          <h2 className="font-mono text-xl md:text-3xl font-black text-white uppercase select-none">Who Picked It?</h2>
        </div>

        <div className="flex items-center gap-3">
          <RoomCodeBadge code={room.code} color="#8b5cf6" />
          <div className="flex items-center gap-2 border-4 border-violet-500 px-4 py-2 font-mono font-bold tracking-wide" style={{ boxShadow: '3px 3px 0px #8b5cf6' }}>
            <span className="w-2.5 h-2.5 rounded-full bg-violet-400 animate-ping inline-block" />
            <span className="text-violet-400 font-bold uppercase tracking-wide">
              {phase === 'submitting' && poolRemaining !== null ? `${poolRemaining}s to submit` :
               phase === 'submitting' ? 'Setup Phase' :
               phase === 'voting' && remaining !== null ? `${remaining}s to vote` : 'Voting Active'}
            </span>
          </div>
        </div>
      </div>

      {/* Phase: Submitting */}
      {phase === 'submitting' && !hasSubmitted && (
        <div className="space-y-6">
          <div className="border-4 border-white bg-transparent p-6 text-center max-w-md mx-auto font-mono uppercase" style={{ boxShadow: '4px 4px 0px rgba(255,255,255,0.2)' }}>
            <span className="text-[10px] uppercase tracking-widest text-accent font-bold block mb-1">Add to Pool</span>
            <p className="text-textMuted text-sm font-bold">
              Choose a track that you want to slip into the game. Let's see who can guess it's yours!
            </p>
            <div className="flex items-center justify-center gap-3 mt-4 text-xs font-bold text-textMuted uppercase">
              <span>{submitted} / {needed} submitted</span>
              <div className="w-24 h-3 border-2 border-white bg-transparent overflow-hidden">
                <div className="h-full bg-accent" style={{ width: `${(submitted / needed) * 100}%` }} />
              </div>
              {poolRemaining !== null && <span>· {poolRemaining}s left</span>}
            </div>
          </div>
          <SongSearchPicker onPick={submitSong} buttonLabel="Add to Pool" />
        </div>
      )}

      {phase === 'submitting' && hasSubmitted && (
        <div className="text-center py-10 md:py-20 flex flex-col items-center justify-center gap-4 border-4 border-white/20 bg-transparent font-mono uppercase">
          <div className="w-14 h-14 border-4 border-white/20 flex items-center justify-center text-xl animate-bounce">
            ⏳
          </div>
          <p className="text-textMuted max-w-sm">
            Your song is in the pool! Waiting for other players to submit ({submitted} / {needed} done)
            {poolRemaining !== null ? ` — starts in ${poolRemaining}s regardless` : '…'}
          </p>
        </div>
      )}

      {/* Phase: Voting or Revealed */}
      {(phase === 'voting' || phase === 'revealed') && round && (
        <div className="flex flex-col items-center py-3 md:py-6">
          {/* Sleek artwork view */}
          <div className="relative group overflow-hidden border-4 border-white w-56 h-56 transition-all duration-300 hover:scale-105" style={{ boxShadow: '4px 4px 0px rgba(255,255,255,0.2)' }}>
            <img src={round.albumArtUrl} alt="" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent flex items-end p-4">
              <div className="min-w-0 font-mono uppercase">
                <div className="text-xs text-accent font-bold tracking-wider">Playing Now</div>
                <div className="text-white font-black text-sm truncate">{round.title}</div>
                <div className="text-textMuted text-xs truncate">{round.artist}</div>
              </div>
            </div>
          </div>

          {/* Custom Audio Player UI */}
          {phase === 'voting' && round.previewUrl && (
            <div className="w-full max-w-sm mt-6 border-4 border-violet-500 bg-transparent p-4 flex flex-col gap-3 font-mono" style={{ boxShadow: '4px 4px 0px #8b5cf6' }}>
              <div className="flex items-center gap-4">
                <button 
                  onClick={togglePlay}
                  className="w-12 h-12 border-4 border-violet-500 bg-transparent text-violet-500 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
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
                
                <div className="flex-1 flex items-end gap-1 h-6">
                  <span className={`w-1.5 bg-violet-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-1' : 'h-1.5'}`} />
                  <span className={`w-1.5 bg-violet-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-2' : 'h-1'}`} />
                  <span className={`w-1.5 bg-violet-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-3' : 'h-2'}`} />
                  <span className={`w-1.5 bg-violet-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-4' : 'h-1.5'}`} />
                  <span className={`w-1.5 bg-violet-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-2' : 'h-1'}`} />
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs text-textMuted font-mono">
                <span>0:{Math.floor(currentTime).toString().padStart(2, '0')}</span>
                <div className="flex-1 h-3 border-2 border-white bg-transparent overflow-hidden">
                  <div className="h-full bg-violet-500 transition-all duration-100" style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }} />
                </div>
                <span>0:{Math.floor(duration || 30).toString().padStart(2, '0')}</span>
              </div>
            </div>
          )}

          {/* Vote Cards Grid */}
          {isSubmitter ? (
            <div className="w-full max-w-md mt-6 md:mt-8 border-4 border-violet-500 bg-violet-500/10 p-5 text-center font-mono uppercase" style={{ boxShadow: '4px 4px 0px #8b5cf6' }}>
              <p className="text-textMuted text-sm font-bold">
                This is <span className="text-violet-300">your</span> song in the pool — sit back and see who falls for it.
              </p>
            </div>
          ) : (
            <div className="w-full max-w-md grid grid-cols-2 gap-4 mt-6 md:mt-8 font-mono">
              {round.candidates?.map((c) => {
                const isCorrect = phase === 'revealed' && c.id === revealInfo?.submittedByPlayerId
                const isMySelected = myVote === c.id
                
                let borderClass = 'border-white'
                let shadowColor = 'rgba(255,255,255,0.1)'
                let textClass = 'text-white'
                
                if (isCorrect) {
                  borderClass = 'border-emerald-500'
                  shadowColor = '#10b981'
                  textClass = 'text-emerald-400 font-black'
                } else if (isMySelected) {
                  borderClass = 'border-violet-500'
                  shadowColor = '#8b5cf6'
                  textClass = 'text-violet-400 font-black'
                }

                return (
                  <button
                    key={c.id}
                    disabled={phase === 'revealed' || !!myVote}
                    onClick={() => vote(c.id)}
                    className={`border-4 px-4 py-3 text-sm font-bold transition-all duration-150 flex items-center gap-2.5 active:scale-95 cursor-pointer uppercase ${borderClass} ${textClass}`}
                    style={{
                      boxShadow: `2px 2px 0px ${shadowColor}`
                    }}
                  >
                    <div className={`w-6 h-6 border-2 flex items-center justify-center text-[10px] font-bold ${
                      isCorrect ? 'border-emerald-500 text-emerald-400' : isMySelected ? 'border-violet-500 text-violet-400' : 'border-white text-white'
                    }`}>
                      {c.nickname.substring(0, 2).toUpperCase()}
                    </div>
                    <span className="truncate">{c.nickname}</span>
                  </button>
                )
              })}
            </div>
          )}

          {/* Reveal Info */}
          {phase === 'revealed' && (
            <div className="mt-6 md:mt-8 text-center border-4 border-violet-500 p-4 md:p-6 w-full max-w-md font-mono uppercase" style={{ boxShadow: '4px 4px 0px #8b5cf6' }}>
              <span className="text-[10px] uppercase tracking-widest text-accent font-bold block mb-2">Answer Revealed</span>
              <p className="text-textMuted text-sm font-bold">
                Submitted by <span className="text-violet-400 text-lg font-black">{revealInfo?.submitterNickname}</span>
              </p>

              {revealInfo?.voteBreakdown?.length > 0 && (
                <div className="mt-5 pt-5 border-t-4 border-violet-500/30 text-left space-y-2">
                  <span className="text-[10px] uppercase tracking-widest text-textFaint font-bold block mb-2 text-center">Who Voted For Whom</span>
                  {revealInfo.voteBreakdown.map((v) => (
                    <div key={v.voterId} className="flex items-center justify-between text-xs text-textMuted border-2 border-white/20 px-3 py-1.5">
                      <span className="text-white font-bold">{v.voterNickname}</span>
                      <span>→ {v.votedForNickname}</span>
                    </div>
                  ))}
                </div>
              )}

              {revealInfo?.afkPlayers?.length > 0 && (
                <div className="mt-3 text-xs text-textFaint italic font-bold">
                  {revealInfo.afkPlayers.map((p) => p.nickname).join(', ')} didn't vote in time.
                </div>
              )}
              
              {me.isHost && (
                <button 
                  onClick={nextRound} 
                  onMouseEnter={() => setHoveredButton('next')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="mt-6 border-4 border-violet-500 hover:border-white hover:text-white bg-transparent text-violet-400 font-black px-8 py-3 transition-colors cursor-pointer text-sm uppercase tracking-wider"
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
    <div className="min-h-screen md:h-screen px-4 md:px-6 py-4 md:py-10 bg-bgDeep text-text relative overflow-hidden flex flex-col justify-center">
      <FloatingAlbums />

      {/* Mode Ambient Light */}
      <div className="absolute w-96 h-96 rounded-full bg-violet-500/10 blur-[100px] top-10 left-10 pointer-events-none" />

      {/* Hidden native audio tag */}
      {round?.previewUrl && (phase === 'voting' || phase === 'revealed') && (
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

      {/* Desktop: main stage + sidebar (leaderboard stacked above chat), unchanged from before */}
      <div className="hidden md:grid md:h-full md:min-h-0 max-w-6xl mx-auto w-full relative z-10 grid-cols-[1fr_340px] gap-8 items-stretch">
        <div 
          className="border-4 border-violet-500 bg-transparent p-8 animate-fade-in-up flex flex-col justify-between h-full min-h-0"
          style={{ boxShadow: '6px 6px 0px #8b5cf6' }}
        >
          {mainStagePanel}
        </div>

        <div className="flex flex-col gap-6 h-full min-h-0">
          <div className="shrink-0">{leaderboardPanel}</div>
          <div className="flex-1 min-h-0 flex flex-col">{chatPanel}</div>
        </div>
      </div>

      {/* Mobile: game on top, leaderboard + chat split across the bottom */}
      <div className="md:hidden relative z-10 flex flex-col h-[calc(100dvh-2rem)] gap-3">
        <div
          className="border-4 border-violet-500 bg-transparent p-4 flex-[3] min-h-0 overflow-y-auto"
          style={{ boxShadow: '6px 6px 0px #8b5cf6' }}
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
