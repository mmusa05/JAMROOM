import { useEffect, useState, useRef } from 'react'
import SongSearchPicker from '../../components/SongSearchPicker.jsx'
import ChatPanel from '../../components/ChatPanel.jsx'
import MusicalDoodlesBackground from '../../components/MusicalDoodlesBackground.jsx'
import RoomCodeBadge from '../../components/RoomCodeBadge.jsx'

export default function MusicalConfessions({ room, me, players, connection }) {
  const [phase, setPhase] = useState('pickSong') // pickSong | writeConfession | waiting | reveal
  const [chosenTrack, setChosenTrack] = useState(null)
  const [confessionText, setConfessionText] = useState('')
  const [submitted, setSubmitted] = useState(0)
  const [needed, setNeeded] = useState(0)
  const [current, setCurrent] = useState(null)
  const [myTurnToChoose, setMyTurnToChoose] = useState(false)
  const [revealMessage, setRevealMessage] = useState('')
  const [index, setIndex] = useState(0)
  const [messages, setMessages] = useState([])
  const [afkRemaining, setAfkRemaining] = useState(null)
  const [hoveredButton, setHoveredButton] = useState(null)
  const [activeInput, setActiveInput] = useState(null)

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
    function onShown(data) {
      setCurrent(data)
      setIndex(data.index)
      setPhase('reveal')
      setRevealMessage('')
      setMyTurnToChoose(false)
      setAfkRemaining(null)
    }
    function onYourTurn() {
      setMyTurnToChoose(true)
    }
    function onAfkTick(data) {
      setCurrent((prevCurrent) => {
        if (prevCurrent && data.confessionId === prevCurrent.confessionId) {
          setAfkRemaining(data.remaining)
        }
        return prevCurrent
      })
    }
    function onConfessorAfk(data) {
      setMessages((prev) => [
        ...prev,
        { id: `afk-${Date.now()}`, type: 'System', playerNickname: 'System', text: `${data.nickname} went AFK — staying anonymous.` },
      ])
    }
    function onChoiceMade(data) {
      setCurrent((prevCurrent) => {
        if (prevCurrent && data.confessionId === prevCurrent.confessionId) {
          setRevealMessage(data.message)
        }
        return prevCurrent
      })
    }
    function onChat(msg) {
      setMessages((prev) => [...prev, msg])
    }

    connection.on('PoolUpdated', onPool)
    connection.on('ConfessionShown', onShown)
    connection.on('YourConfessionIsUp', onYourTurn)
    connection.on('ConfessionAfkTick', onAfkTick)
    connection.on('ConfessorWentAfk', onConfessorAfk)
    connection.on('ConfessionRevealChoiceMade', onChoiceMade)
    connection.on('ChatMessageReceived', onChat)

    connection.invoke('RequestRoomState', room.code)

    return () => {
      connection.off('PoolUpdated', onPool)
      connection.off('ConfessionShown', onShown)
      connection.off('YourConfessionIsUp', onYourTurn)
      connection.off('ConfessionAfkTick', onAfkTick)
      connection.off('ConfessorWentAfk', onConfessorAfk)
      connection.off('ConfessionRevealChoiceMade', onChoiceMade)
      connection.off('ChatMessageReceived', onChat)
    }
  }, [connection])

  // Sync audio source
  useEffect(() => {
    if (audioRef.current) {
      if (current?.previewUrl && phase === 'reveal') {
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
  }, [current?.previewUrl, phase])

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

  async function sendChat(text) {
    await connection.invoke('SendChatMessage', room.code, null, text, 'Chat')
  }

  function pickSong(track) {
    setChosenTrack(track)
    setPhase('writeConfession')
  }

  async function submitConfession() {
    if (!confessionText.trim() || !chosenTrack) return
    await connection.invoke(
      'SubmitConfessionPair',
      room.code,
      chosenTrack.trackId,
      chosenTrack.title,
      chosenTrack.artist,
      chosenTrack.albumArtUrl,
      chosenTrack.previewUrl,
      confessionText.trim()
    )
    setPhase((prev) => (prev === 'reveal' ? prev : 'waiting'))
  }

  async function chooseReveal(choice) {
    await connection.invoke('SetConfessionRevealChoice', room.code, current.confessionId, choice)
  }

  async function nextConfession() {
    await connection.invoke('NextConfession', room.code, index)
  }

  const membersPanel = (
    <div className="border-4 border-white p-5 font-mono uppercase bg-transparent shrink-0 h-full overflow-y-auto" style={{ boxShadow: '4px 4px 0px rgba(255,255,255,0.2)' }}>
      <div className="text-xs uppercase tracking-wider text-textMuted font-bold mb-3 border-b-2 border-white/20 pb-2">Lounge Members</div>
      <ul className="space-y-2 text-sm">
        {players.map((p) => (
          <li key={p.id} className={`flex items-center gap-2 ${p.isConnected === false ? 'text-textFaint opacity-50' : 'text-slate-300'}`}>
            <div className="w-6 h-6 border-2 border-white flex items-center justify-center text-[10px] font-bold">
              {p.nickname.substring(0, 2).toUpperCase()}
            </div>
            <span className="font-bold">
              {p.nickname} {p.isHost && <span className="text-amber-300">👑</span>}
            </span>
            {p.isConnected === false && (
              <span className="text-[8px] border border-textFaint px-1 py-0.5 tracking-widest shrink-0">OFFLINE</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )

  const chatPanel = (
    <ChatPanel 
      messages={messages} 
      onSend={sendChat} 
      placeholder="Discuss this confession..." 
      className="h-full"
    />
  )

  const mainStagePanel = (
    <>
      <div className="flex items-center justify-between border-b-4 border-rose-500/30 pb-3 md:pb-4 mb-4 md:mb-8">
        <div className="text-left font-mono uppercase">
          <span className="text-[10px] uppercase font-bold text-rose-400 block mb-0.5">Mode Active</span>
          <h2 className="text-lg md:text-3xl font-black text-white select-none">Musical Confessions</h2>
        </div>
        <div className="flex items-center gap-3">
          <RoomCodeBadge code={room.code} color="#f43f5e" />
          <div className="flex items-center gap-2 border-4 border-rose-500 px-4 py-2 font-mono font-bold tracking-wide" style={{ boxShadow: '3px 3px 0px #f43f5e' }}>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-ping inline-block mr-1.5" />
            <span className="font-mono text-rose-400 font-bold tracking-wide text-xs uppercase">
              {phase === 'reveal' && !revealMessage && afkRemaining !== null
                ? `${afkRemaining}s to decide`
                : 'Confessions Pool'}
            </span>
          </div>
        </div>
      </div>

      {phase === 'pickSong' && (
        <div className="space-y-4">
          <div className="border-4 border-white bg-transparent p-4 text-sm text-textMuted max-w-sm mx-auto mb-4 font-mono uppercase font-bold" style={{ boxShadow: '2px 2px 0px rgba(255,255,255,0.1)' }}>
            Choose a song that has a story or secret confession associated with it for you.
          </div>
          <SongSearchPicker onPick={pickSong} buttonLabel="Confess about this track" />
        </div>
      )}

      {phase === 'writeConfession' && chosenTrack && (
        <div className="text-left space-y-6 max-w-md mx-auto">
          <div className="flex items-center gap-3 border-4 border-rose-500 p-4 font-mono uppercase" style={{ boxShadow: '4px 4px 0px #f43f5e' }}>
            {chosenTrack.albumArtUrl && (
              <img src={chosenTrack.albumArtUrl} alt="" className="w-12 h-12 border-2 border-white object-cover animate-pulse" />
            )}
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-rose-400">Mystery Track Chosen</span>
              <div className="text-sm font-black text-white truncate">{chosenTrack.title}</div>
              <div className="text-xs text-textMuted truncate">{chosenTrack.artist}</div>
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase font-mono font-bold text-textMuted mb-2 px-1">Write your Confession</label>
            <textarea
              value={confessionText}
              onChange={(e) => setConfessionText(e.target.value)}
              placeholder="I LISTENED TO THIS WHILE... / THIS SONG ALWAYS REMINDS ME OF..."
              rows={5}
              className="w-full bg-transparent border-4 border-white p-5 outline-none placeholder:text-textFaint text-base focus:border-rose-400 transition-all font-bold uppercase"
              style={{
                borderColor: activeInput === 'confession' ? '#f43f5e' : 'white',
                boxShadow: activeInput === 'confession' ? '2px 2px 0px #f43f5e' : 'none'
              }}
              onFocus={() => setActiveInput('confession')}
              onBlur={() => setActiveInput(null)}
            />
          </div>

          <button 
            onClick={submitConfession} 
            onMouseEnter={() => setHoveredButton('submit')}
            onMouseLeave={() => setHoveredButton(null)}
            className="w-full border-4 border-rose-500 hover:border-white hover:text-white bg-transparent text-rose-400 font-black py-4 transition-colors cursor-pointer text-center text-sm font-mono uppercase tracking-wider"
            style={{
              boxShadow: hoveredButton === 'submit' ? '4px 4px 0px #f43f5e' : '2px 2px 0px rgba(255,255,255,0.1)'
            }}
          >
            Submit Confession
          </button>
        </div>
      )}

      {phase === 'waiting' && (
        <div className="text-center py-10 md:py-20 flex flex-col items-center justify-center gap-4 border-4 border-white/20 bg-transparent font-mono uppercase">
          <div className="w-14 h-14 border-4 border-white/20 flex items-center justify-center text-xl animate-bounce">
            ⏳
          </div>
          <p className="text-textMuted max-w-sm">
            Confession logged! Waiting for other players to submit ({submitted} / {needed} done)...
          </p>
        </div>
      )}

      {phase === 'reveal' && current && (
        <div className="flex flex-col items-center py-2 md:py-4">
          {/* Artwork */}
          <div className="relative overflow-hidden border-4 border-white w-40 h-40 md:w-48 md:h-48 transition-all duration-300 hover:scale-105 mb-4 md:mb-6" style={{ boxShadow: '4px 4px 0px rgba(255,255,255,0.2)' }}>
            <img src={current.albumArtUrl} alt="" className="w-full h-full object-cover" />
          </div>

          {/* Custom Audio Player UI */}
          {current.previewUrl && (
            <div className="w-full max-w-sm mb-6 md:mb-8 border-4 border-rose-500 bg-transparent p-4 flex flex-col gap-3 font-mono" style={{ boxShadow: '4px 4px 0px #f43f5e' }}>
              <div className="flex items-center gap-4">
                <button 
                  onClick={togglePlay}
                  className="w-12 h-12 border-4 border-rose-500 bg-transparent text-rose-500 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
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
                  <span className={`w-1.5 bg-rose-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-1' : 'h-1.5'}`} />
                  <span className={`w-1.5 bg-rose-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-2' : 'h-1'}`} />
                  <span className={`w-1.5 bg-rose-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-3' : 'h-2'}`} />
                  <span className={`w-1.5 bg-rose-500 transition-all duration-300 ${isPlaying ? 'animate-equalizer-4' : 'h-1.5'}`} />
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs text-textMuted font-mono">
                <span>0:{Math.floor(currentTime).toString().padStart(2, '0')}</span>
                <div className="flex-1 h-3 border-2 border-white bg-transparent overflow-hidden">
                  <div className="h-full bg-rose-500 transition-all" style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }} />
                </div>
              </div>
            </div>
          )}

          {/* Confession Card display */}
          <div className="w-full max-w-lg border-4 border-rose-500 bg-rose-500/10 p-6 mb-6 md:mb-8 relative font-mono uppercase text-left" style={{ boxShadow: '4px 4px 0px #f43f5e' }}>
            <span className="absolute top-4 left-6 text-4xl text-rose-500/20">“</span>
            <p className="text-white leading-relaxed font-bold px-4 my-2">
              {current.text}
            </p>
            <span className="absolute bottom-1 right-6 text-4xl text-rose-500/20">”</span>
          </div>

          {/* Actions for Confessor */}
          {myTurnToChoose && !revealMessage && (
            <div className="flex gap-4 justify-center w-full max-w-sm font-mono uppercase">
              <button 
                onClick={() => chooseReveal('Revealed')} 
                onMouseEnter={() => setHoveredButton('reveal_id')}
                onMouseLeave={() => setHoveredButton(null)}
                className="flex-1 border-4 border-emerald-500 bg-transparent text-emerald-400 font-black py-3 text-sm transition-colors cursor-pointer"
                style={{
                  boxShadow: hoveredButton === 'reveal_id' ? '4px 4px 0px #10b981' : '2px 2px 0px rgba(255,255,255,0.1)'
                }}
              >
                Reveal Identity
              </button>
              <button 
                onClick={() => chooseReveal('Anonymous')} 
                onMouseEnter={() => setHoveredButton('anonymous')}
                onMouseLeave={() => setHoveredButton(null)}
                className="flex-1 border-4 border-rose-500 bg-transparent text-rose-400 font-black py-3 text-sm transition-colors cursor-pointer"
                style={{
                  boxShadow: hoveredButton === 'anonymous' ? '4px 4px 0px #f43f5e' : '2px 2px 0px rgba(255,255,255,0.1)'
                }}
              >
                Stay Anonymous
              </button>
            </div>
          )}

          {/* Reveal Result message */}
          {revealMessage && (
            <div className="border-4 border-rose-500 bg-rose-500/10 px-6 py-4 text-sm font-bold uppercase tracking-wider text-accent max-w-xs animate-pulse font-mono" style={{ boxShadow: '2px 2px 0px #f43f5e' }}>
              📣 {revealMessage}
            </div>
          )}

          {/* Next Button for Host */}
          {me.isHost && (
            <button 
              onClick={nextConfession} 
              onMouseEnter={() => setHoveredButton('next')}
              onMouseLeave={() => setHoveredButton(null)}
              className="mt-6 md:mt-8 border-4 border-rose-500 hover:border-white hover:text-white bg-transparent text-rose-500 font-bold px-8 py-3 transition-colors cursor-pointer text-sm font-mono uppercase tracking-wider"
            >
              Next Confession
            </button>
          )}
        </div>
      )}
    </>
  )

  const showSidebar = phase === 'waiting' || phase === 'reveal'

  return (
    <div className="min-h-screen md:h-screen px-4 py-4 md:py-8 bg-[#050000] text-text relative overflow-hidden flex flex-col justify-center">
      <MusicalDoodlesBackground />

      {/* Mode Ambient Light */}
      <div className="absolute w-96 h-96 rounded-full bg-rose-500/10 blur-[100px] top-10 left-10 pointer-events-none" />

      {/* Hidden native audio tag */}
      {current?.previewUrl && phase === 'reveal' && (
        <audio
          ref={audioRef}
          src={current.previewUrl}
          className="hidden"
          autoPlay
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.target.duration)}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Desktop: unchanged from before — sidebar only during waiting/reveal */}
      <div className={`hidden md:grid md:h-full md:min-h-0 ${showSidebar ? 'max-w-7xl mx-auto w-full relative z-10 grid-cols-[1fr_340px] gap-6 items-stretch' : 'max-w-xl mx-auto w-full relative z-10'}`}>
        <div 
          className="border-4 border-rose-500 bg-transparent p-8 animate-fade-in-up text-center flex flex-col justify-between h-full min-h-[480px]"
          style={{ boxShadow: '6px 6px 0px #f43f5e' }}
        >
          <div>{mainStagePanel}</div>
        </div>

        {showSidebar && (
          <div className="flex flex-col gap-6 h-full min-h-0 text-left">
            <div className="shrink-0">{membersPanel}</div>
            <div className="flex-1 min-h-0 flex flex-col">{chatPanel}</div>
          </div>
        )}
      </div>

      {/* Mobile: same conditional — full-height single panel while picking/writing,
          top/bottom split (members + chat) once there's something to show alongside it */}
      {showSidebar ? (
        <div className="md:hidden relative z-10 flex flex-col h-[calc(100dvh-2rem)] gap-3">
          <div
            className="border-4 border-rose-500 bg-transparent p-4 flex-[3] min-h-0 overflow-y-auto text-center"
            style={{ boxShadow: '6px 6px 0px #f43f5e' }}
          >
            {mainStagePanel}
          </div>
          <div className="flex-[2] min-h-0 grid grid-cols-2 gap-3">
            <div className="min-h-0 overflow-hidden">{membersPanel}</div>
            <div className="min-h-0 overflow-hidden">{chatPanel}</div>
          </div>
        </div>
      ) : (
        <div className="md:hidden relative z-10 max-w-xl mx-auto w-full">
          <div
            className="border-4 border-rose-500 bg-transparent p-4 text-center"
            style={{ boxShadow: '6px 6px 0px #f43f5e' }}
          >
            {mainStagePanel}
          </div>
        </div>
      )}
    </div>
  )
}
