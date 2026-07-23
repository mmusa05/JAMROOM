import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getNickname, setSessionToken } from '../lib/session.js'
import { ensureConnected } from '../lib/signalr.js'
import MusicalDoodlesBackground from '../components/MusicalDoodlesBackground.jsx'
import AlbumCluster from '../components/AlbumCluster.jsx'

const modeLabels = {
  GuessTheSong: 'Guess the Song',
  MusicalConfessions: 'Musical Confessions',
  WhoPickedIt: 'Who Picked It?',
  GuessTheAlbum: 'Guess the Album',
  JamSession: 'Jam Session',
}

const modeColors = {
  GuessTheSong: '#f59e0b',
  MusicalConfessions: '#f43f5e',
  WhoPickedIt: '#8b5cf6',
  GuessTheAlbum: '#10b981',
  JamSession: '#0ea5e9',
}

const modeGlows = {
  GuessTheSong: 'bg-amber-600',
  MusicalConfessions: 'bg-rose-600',
  WhoPickedIt: 'bg-violet-600',
  GuessTheAlbum: 'bg-emerald-600',
  JamSession: 'bg-sky-600',
}

export default function ModeEntry() {
  const { modeId } = useParams()
  const navigate = useNavigate()
  const [view, setView] = useState('choice') // choice | create | joinCode
  const [code, setCode] = useState('')
  const [options, setOptions] = useState({
    isPublic: true,
    maxPlayers: 8,
    numberOfRounds: 6,
    timerSeconds: 30,
    languageTag: 'English',
  })
  const [error, setError] = useState('')
  const [hoveredButton, setHoveredButton] = useState(null)
  const [activeInput, setActiveInput] = useState(null)
  const [isInputFocused, setIsInputFocused] = useState(false)

  const currentColor = modeColors[modeId] || '#ef4444'
  const currentGlow = modeGlows[modeId] || 'bg-red-600'
  const currentLabel = modeLabels[modeId] || modeId

  async function createRoom() {
    try {
      const conn = await ensureConnected()
      const nickname = getNickname()
      const result = await conn.invoke(
        'CreateRoom',
        nickname,
        modeId,
        options.isPublic,
        Number(options.maxPlayers),
        Number(options.numberOfRounds),
        Number(options.timerSeconds),
        options.languageTag
      )
      setSessionToken(result.room.code, result.player.sessionToken)
      navigate(`/room/${result.room.code}`)
    } catch (err) {
      setError(err?.message || 'Failed to create room.')
    }
  }

  async function joinRandom() {
    try {
      const conn = await ensureConnected()
      const nickname = getNickname()
      const result = await conn.invoke('JoinRandomRoom', modeId, nickname)
      if (!result) {
        setError("Couldn't find or create a room right now.")
        return
      }
      setSessionToken(result.room.code, result.player.sessionToken)
      navigate(`/room/${result.room.code}`)
    } catch (err) {
      setError(err?.message || 'Failed to matchmake.')
    }
  }

  async function joinWithCode(e) {
    e.preventDefault()
    try {
      const conn = await ensureConnected()
      const nickname = getNickname()
      const result = await conn.invoke('JoinRoom', code.toUpperCase(), nickname)
      if (!result) {
        setError('Room not found, full, or already started.')
        return
      }
      setSessionToken(result.room.code, result.player.sessionToken)
      navigate(`/room/${result.room.code}`)
    } catch (err) {
      setError(err?.message || 'Failed to join room.')
    }
  }

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#050000] text-text px-8 py-12 flex flex-col justify-center">
      <MusicalDoodlesBackground />

      {/* Decorative Glow */}
      <div className={`absolute w-80 h-80 rounded-full blur-[100px] z-0 opacity-20 top-1/2 left-1/4 -translate-y-1/2 ${currentGlow}`} />

      <div className="max-w-6xl mx-auto w-full relative z-10 animate-fade-in-up">
        {/* Logo / Header */}
        <div className="mb-12 text-left">
          <h1 
            className="font-mono text-5xl md:text-7xl tracking-tighter font-black text-white mb-2 uppercase select-none transition-all duration-300"
            style={{ textShadow: `5px 5px 0px ${currentColor}` }}
          >
            {currentLabel}
            <span style={{ color: currentColor }}>.</span>
          </h1>
        </div>

        {/* Content layout grid */}
        <div className="grid md:grid-cols-[1.2fr_0.8fr] gap-12 items-center">
          <div className="w-full flex flex-col items-start relative z-10">
            <div className="text-xs uppercase tracking-widest font-mono text-textMuted mb-6 flex items-center gap-2">
              <span>Configure Game</span>
              <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ backgroundColor: currentColor }} />
            </div>

            {view === 'choice' && (
              <div className="flex flex-col gap-5 w-full max-w-md select-none">
                {[
                  { id: 'create', label: 'Host a New Room' },
                  { id: 'matchmake', label: 'Matchmake (Join Random)' },
                  { id: 'joinCode', label: 'Enter Room Code' }
                ]
                  // Jam Session is friends-only — no random matchmaking.
                  .filter((opt) => !(modeId === 'JamSession' && opt.id === 'matchmake'))
                  .map((opt) => {
                  const isHovered = hoveredButton === opt.id
                  return (
                    <button
                      key={opt.id}
                      onClick={() => {
                        if (opt.id === 'create') setView('create')
                        else if (opt.id === 'matchmake') joinRandom()
                        else if (opt.id === 'joinCode') setView('joinCode')
                      }}
                      onMouseEnter={() => setHoveredButton(opt.id)}
                      onMouseLeave={() => setHoveredButton(null)}
                      className="relative group text-left px-8 py-5 border-4 bg-transparent text-white font-mono text-xl md:text-2xl font-black uppercase tracking-wider transform transition-all duration-150 hover:translate-x-3 hover:-translate-y-1 active:translate-x-0 active:translate-y-0 cursor-pointer"
                      style={{
                        boxShadow: isHovered ? `6px 6px 0px ${currentColor}` : '4px 4px 0px rgba(255,255,255,0.2)',
                        borderColor: isHovered ? currentColor : 'white',
                      }}
                    >
                      <span 
                        className={`absolute -left-8 top-1/2 -translate-y-1/2 text-2xl transition-all duration-150 ${
                          isHovered ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'
                        }`}
                        style={{ color: currentColor }}
                      >
                        ▶
                      </span>
                      {opt.label}
                    </button>
                  )
                })}

                <button
                  onClick={() => navigate('/')}
                  onMouseEnter={() => setHoveredButton('back_home')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="mt-4 font-mono text-lg font-bold uppercase tracking-wider text-textMuted hover:text-white transition-colors duration-150 flex items-center gap-2 cursor-pointer w-fit"
                >
                  <span style={{ color: hoveredButton === 'back_home' ? currentColor : 'inherit' }}>←</span> Back to Lounge
                </button>
              </div>
            )}

            {view === 'joinCode' && (
              <form onSubmit={joinWithCode} className="w-full max-w-md space-y-6">
                <div className="font-mono text-sm text-textMuted uppercase tracking-wider mb-2">
                  Enter the 6-letter room code shared by the host:
                </div>

                <div className="relative">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="CODE"
                    maxLength={6}
                    className="w-full bg-transparent border-4 border-white px-6 py-4 text-center font-mono text-3xl font-black tracking-[0.4em] uppercase outline-none transition-all duration-150 text-white"
                    style={{
                      borderColor: isInputFocused ? currentColor : 'white',
                      boxShadow: isInputFocused ? `6px 6px 0px ${currentColor}` : '4px 4px 0px rgba(255,255,255,0.2)',
                    }}
                    onFocus={() => setIsInputFocused(true)}
                    onBlur={() => setIsInputFocused(false)}
                    autoFocus
                  />
                </div>

                <button 
                  type="submit" 
                  onMouseEnter={() => setHoveredButton('connect')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="relative w-full text-left px-8 py-5 border-4 bg-transparent text-white font-mono text-2xl font-black uppercase tracking-wider transform transition-all duration-150 hover:translate-x-3 hover:-translate-y-1 active:translate-x-0 active:translate-y-0 cursor-pointer"
                  style={{
                    boxShadow: hoveredButton === 'connect' ? `6px 6px 0px ${currentColor}` : '4px 4px 0px rgba(255,255,255,0.2)',
                    borderColor: hoveredButton === 'connect' ? currentColor : 'white',
                  }}
                >
                  <span 
                    className={`absolute -left-8 top-1/2 -translate-y-1/2 text-2xl transition-all duration-150 ${
                      hoveredButton === 'connect' ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'
                    }`}
                    style={{ color: currentColor }}
                  >
                    ▶
                  </span>
                  Connect to Room
                </button>

                <button 
                  type="button" 
                  onClick={() => setView('choice')} 
                  onMouseEnter={() => setHoveredButton('back_choice')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="font-mono text-lg font-bold uppercase tracking-wider text-textMuted hover:text-white transition-colors duration-150 flex items-center gap-2 cursor-pointer w-fit"
                >
                  <span style={{ color: hoveredButton === 'back_choice' ? currentColor : 'inherit' }}>←</span> Back
                </button>
              </form>
            )}

            {view === 'create' && (
              <div className="w-full max-w-md space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <div className="flex flex-col">
                    <span className="text-xs uppercase tracking-wider text-textMuted font-mono font-bold mb-2">Max Players</span>
                    <input
                      type="number" min={2} max={10} value={options.maxPlayers}
                      onChange={(e) => setOptions({ ...options, maxPlayers: e.target.value })}
                      className="w-full bg-transparent border-4 border-white px-4 py-3 outline-none font-mono text-lg font-bold text-white transition-all duration-150"
                      style={{
                        borderColor: activeInput === 'maxPlayers' ? currentColor : 'white',
                        boxShadow: activeInput === 'maxPlayers' ? `4px 4px 0px ${currentColor}` : '2px 2px 0px rgba(255,255,255,0.2)',
                      }}
                      onFocus={() => setActiveInput('maxPlayers')}
                      onBlur={() => setActiveInput(null)}
                    />
                  </div>

                  {modeId !== 'JamSession' && (
                  <div className="flex flex-col">
                    <span className="text-xs uppercase tracking-wider text-textMuted font-mono font-bold mb-2">Rounds</span>
                    <input
                      type="number" min={1} max={20} value={options.numberOfRounds}
                      onChange={(e) => setOptions({ ...options, numberOfRounds: e.target.value })}
                      className="w-full bg-transparent border-4 border-white px-4 py-3 outline-none font-mono text-lg font-bold text-white transition-all duration-150"
                      style={{
                        borderColor: activeInput === 'rounds' ? currentColor : 'white',
                        boxShadow: activeInput === 'rounds' ? `4px 4px 0px ${currentColor}` : '2px 2px 0px rgba(255,255,255,0.2)',
                      }}
                      onFocus={() => setActiveInput('rounds')}
                      onBlur={() => setActiveInput(null)}
                    />
                  </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-6">
                  {modeId !== 'JamSession' && (
                  <div className="flex flex-col">
                    <span className="text-xs uppercase tracking-wider text-textMuted font-mono font-bold mb-2">Round Timer (s)</span>
                    <input
                      type="number" min={10} max={120} value={options.timerSeconds}
                      onChange={(e) => setOptions({ ...options, timerSeconds: e.target.value })}
                      disabled={modeId === 'GuessTheAlbum' || modeId === 'WhoPickedIt'}
                      className="w-full bg-transparent border-4 border-white px-4 py-3 outline-none font-mono text-lg font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150"
                      style={{
                        borderColor: activeInput === 'timer' ? currentColor : 'white',
                        boxShadow: activeInput === 'timer' ? `4px 4px 0px ${currentColor}` : '2px 2px 0px rgba(255,255,255,0.2)',
                      }}
                      onFocus={() => setActiveInput('timer')}
                      onBlur={() => setActiveInput(null)}
                    />
                    {modeId === 'GuessTheAlbum' && (
                      <span className="text-[10px] text-textFaint mt-2 font-mono leading-tight">Fixed at 60s (blur clears at 35s)</span>
                    )}
                    {modeId === 'WhoPickedIt' && (
                      <span className="text-[10px] text-textFaint mt-2 font-mono leading-tight">Fixed at 35s to vote</span>
                    )}
                  </div>
                  )}

                  <div className="flex flex-col">
                    <span className="text-xs uppercase tracking-wider text-textMuted font-mono font-bold mb-2">Language Tag</span>
                    <input
                      type="text" value={options.languageTag}
                      onChange={(e) => setOptions({ ...options, languageTag: e.target.value })}
                      className="w-full bg-transparent border-4 border-white px-4 py-3 outline-none font-mono text-lg font-bold text-white transition-all duration-150"
                      style={{
                        borderColor: activeInput === 'lang' ? currentColor : 'white',
                        boxShadow: activeInput === 'lang' ? `4px 4px 0px ${currentColor}` : '2px 2px 0px rgba(255,255,255,0.2)',
                      }}
                      onFocus={() => setActiveInput('lang')}
                      onBlur={() => setActiveInput(null)}
                    />
                  </div>
                </div>

                {modeId === 'JamSession' ? (
                  <div
                    className="w-full border-4 px-6 py-4 bg-transparent font-mono text-left"
                    style={{ borderColor: currentColor, boxShadow: `2px 2px 0px ${currentColor}` }}
                  >
                    <span className="text-sm font-bold uppercase tracking-wider block" style={{ color: currentColor }}>
                      Private Room
                    </span>
                    <span className="text-[10px] text-textMuted lowercase mt-0.5 block">
                      friends-only — anyone with the code can join, even mid-session
                    </span>
                  </div>
                ) : (
                <button
                  type="button"
                  onClick={() => setOptions({ ...options, isPublic: !options.isPublic })}
                  onMouseEnter={() => setHoveredButton('public')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="w-full flex items-center justify-between border-4 border-white px-6 py-4 bg-transparent text-white font-mono transition-all duration-150 cursor-pointer text-left"
                  style={{
                    borderColor: hoveredButton === 'public' ? currentColor : 'white',
                    boxShadow: hoveredButton === 'public' ? `4px 4px 0px ${currentColor}` : '2px 2px 0px rgba(255,255,255,0.2)',
                  }}
                >
                  <div className="flex flex-col">
                    <span className="text-sm font-bold uppercase tracking-wider">Public Matchmaking</span>
                    <span className="text-[10px] text-textMuted lowercase mt-0.5">Let random players join this room</span>
                  </div>
                  <div 
                    className="w-6 h-6 border-2 flex items-center justify-center font-bold"
                    style={{
                      borderColor: options.isPublic ? currentColor : 'white',
                      color: currentColor
                    }}
                  >
                    {options.isPublic ? '✔' : ''}
                  </div>
                </button>
                )}

                <button 
                  onClick={createRoom} 
                  onMouseEnter={() => setHoveredButton('open')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="relative w-full text-left px-8 py-5 border-4 bg-transparent text-white font-mono text-2xl font-black uppercase tracking-wider transform transition-all duration-150 hover:translate-x-3 hover:-translate-y-1 active:translate-x-0 active:translate-y-0 cursor-pointer"
                  style={{
                    boxShadow: hoveredButton === 'open' ? `6px 6px 0px ${currentColor}` : '4px 4px 0px rgba(255,255,255,0.2)',
                    borderColor: hoveredButton === 'open' ? currentColor : 'white',
                  }}
                >
                  <span 
                    className={`absolute -left-8 top-1/2 -translate-y-1/2 text-2xl transition-all duration-150 ${
                      hoveredButton === 'open' ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'
                    }`}
                    style={{ color: currentColor }}
                  >
                    ▶
                  </span>
                  Open Lobby
                </button>

                <button 
                  type="button" 
                  onClick={() => setView('choice')} 
                  onMouseEnter={() => setHoveredButton('back_choice')}
                  onMouseLeave={() => setHoveredButton(null)}
                  className="font-mono text-lg font-bold uppercase tracking-wider text-textMuted hover:text-white transition-colors duration-150 flex items-center gap-2 cursor-pointer w-fit"
                >
                  <span style={{ color: hoveredButton === 'back_choice' ? currentColor : 'inherit' }}>←</span> Back
                </button>
              </div>
            )}

            {error && (
              <div className="w-full max-w-md border-4 border-rose-500 bg-rose-500/10 p-4 text-rose-500 font-mono text-sm font-bold uppercase tracking-wider text-center mt-6">
                Error: {error}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center justify-center relative">
            <AlbumCluster />
          </div>
        </div>
      </div>
    </div>
  )
}
