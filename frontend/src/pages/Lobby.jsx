import MusicalDoodlesBackground from '../components/MusicalDoodlesBackground.jsx'
import AlbumCluster from '../components/AlbumCluster.jsx'
import { useState } from 'react'

const MODE_CONFIG = {
  GuessTheSong: {
    label: 'Guess the Song',
    color: '#f59e0b',
    colorClass: 'border-amber-400',
    shadowColor: '#f59e0b',
    glowClass: 'bg-amber-600',
    textClass: 'text-amber-400',
    tag: 'AUDIO HUNT',
  },
  MusicalConfessions: {
    label: 'Musical Confessions',
    color: '#f43f5e',
    colorClass: 'border-rose-500',
    shadowColor: '#f43f5e',
    glowClass: 'bg-rose-600',
    textClass: 'text-rose-400',
    tag: 'SECRET SHARING',
  },
  WhoPickedIt: {
    label: 'Who Picked It?',
    color: '#8b5cf6',
    colorClass: 'border-violet-500',
    shadowColor: '#8b5cf6',
    glowClass: 'bg-violet-600',
    textClass: 'text-violet-400',
    tag: 'TASTE PROFILER',
  },
  GuessTheAlbum: {
    label: 'Guess the Album',
    color: '#10b981',
    colorClass: 'border-emerald-500',
    shadowColor: '#10b981',
    glowClass: 'bg-emerald-600',
    textClass: 'text-emerald-400',
    tag: 'ALBUM ORACLE',
  },
  JamSession: {
    label: 'Jam Session',
    color: '#0ea5e9',
    colorClass: 'border-sky-500',
    shadowColor: '#0ea5e9',
    glowClass: 'bg-sky-600',
    textClass: 'text-sky-400',
    tag: 'LIVE LISTENING',
  },
}

export default function Lobby({ room, me, players, connection }) {
  const [copied, setCopied] = useState(false)
  const mode = MODE_CONFIG[room.mode] || MODE_CONFIG.GuessTheSong

  async function startGame() {
    await connection.invoke('StartGame', room.code)
  }

  function copyCode() {
    navigator.clipboard.writeText(room.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const timerLabel =
    room.mode === 'GuessTheAlbum' ? '60s' :
    room.mode === 'WhoPickedIt' ? '35s' :
    `${room.timerSecondsPerRound}s`

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#050000] text-text px-8 py-12 flex flex-col justify-center">
      <MusicalDoodlesBackground />

      {/* Ambient glow */}
      <div className={`absolute w-96 h-96 rounded-full blur-[110px] z-0 opacity-20 pointer-events-none top-20 left-10 ${mode.glowClass}`} />

      <div className="max-w-6xl mx-auto w-full relative z-10 animate-fade-in-up">

        {/* Logo */}
        <div className="mb-10 text-left">
          <h1 className="font-mono text-6xl md:text-8xl tracking-tighter font-black text-white mb-2 select-none" style={{ textShadow: '5px 5px 0px #ef4444' }}>
            JAMROOM<span className="text-red-500">.</span>
          </h1>
        </div>

        {/* Two column — left: lobby info, right: album cluster */}
        <div className="grid md:grid-cols-[1.2fr_0.8fr] gap-12 items-center">

          {/* LEFT — compact lobby panel */}
          <div className="space-y-4">

            {/* Mode title */}
            <div className="mb-2">
              <div
                className={`inline-block border-2 px-2 py-0.5 font-mono font-black text-[9px] uppercase tracking-widest mb-2 ${mode.colorClass} ${mode.textClass}`}
                style={{ boxShadow: `2px 2px 0px ${mode.shadowColor}` }}
              >
                {mode.tag}
              </div>
              <h2
                className="font-mono font-black text-white uppercase text-3xl md:text-4xl leading-none tracking-tight"
                style={{ textShadow: `3px 3px 0px ${mode.shadowColor}` }}
              >
                {mode.label}
              </h2>
              <p className="mt-1 text-[10px] font-mono uppercase text-textMuted tracking-widest flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full animate-ping inline-block" style={{ backgroundColor: mode.color }} />
                Lobby Active — Waiting for players
              </p>
            </div>

            {/* Room Code */}
            <div
              className={`border-4 ${mode.colorClass} bg-transparent px-5 py-4 flex items-center justify-between`}
              style={{ boxShadow: `5px 5px 0px ${mode.shadowColor}` }}
            >
              <div>
                <div className="text-[9px] uppercase font-mono font-bold text-textMuted mb-0.5 tracking-widest">Room Code</div>
                <span className={`font-mono font-black text-3xl tracking-[0.2em] ${mode.textClass}`}>
                  {room.code}
                </span>
                {copied && (
                  <div className="text-[9px] text-emerald-400 font-mono mt-0.5 animate-pulse uppercase font-bold">✓ Copied!</div>
                )}
              </div>
              <button
                onClick={copyCode}
                className={`border-2 ${mode.colorClass} bg-transparent p-2 cursor-pointer hover:scale-105 active:scale-95 transition-transform`}
                style={{ boxShadow: `2px 2px 0px ${mode.shadowColor}` }}
                title="Copy Room Code"
              >
                {copied ? (
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className={`w-4 h-4 ${mode.textClass}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                  </svg>
                )}
              </button>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-3">
              {(room.mode === 'JamSession'
                ? [
                    { label: 'Players', value: `${players.length} / ${room.maxPlayers}` },
                    { label: 'Room', value: 'Private' },
                    { label: 'Join', value: 'Anytime' },
                  ]
                : [
                    { label: 'Players', value: `${players.length} / ${room.maxPlayers}` },
                    { label: 'Rounds', value: room.numberOfRounds },
                    { label: 'Timer', value: timerLabel },
                  ]
              ).map((stat) => (
                <div
                  key={stat.label}
                  className="border-4 border-white bg-transparent py-3 text-center font-mono"
                  style={{ boxShadow: '3px 3px 0px rgba(255,255,255,0.12)' }}
                >
                  <div className="text-[8px] uppercase tracking-widest text-textFaint font-bold mb-0.5">{stat.label}</div>
                  <div className="text-lg font-black text-white">{stat.value}</div>
                </div>
              ))}
            </div>

            {/* Players list */}
            <div className="border-4 border-white bg-transparent" style={{ boxShadow: '4px 4px 0px rgba(255,255,255,0.12)' }}>
              <div className="border-b-4 border-white/20 px-4 py-2 flex items-center justify-between font-mono uppercase">
                <span className="text-[9px] font-bold tracking-widest text-textMuted">Connected Players</span>
                <span className={`text-[9px] font-black tracking-widest ${mode.textClass}`}>{players.length} Ready</span>
              </div>
              <div className="divide-y-2 divide-white/10 max-h-44 overflow-y-auto">
                {players.map((p) => {
                  const isMe = p.id === me.id
                  const isDisconnected = p.isConnected === false
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between px-4 py-2.5 font-mono ${isMe ? 'bg-white/5' : 'bg-transparent'}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-7 h-7 border-2 border-white flex items-center justify-center text-[10px] font-black shrink-0"
                          style={isMe ? { backgroundColor: mode.color, color: '#050000' } : {}}
                        >
                          {p.nickname.substring(0, 2).toUpperCase()}
                        </div>
                        <span className={`text-sm font-bold uppercase ${isMe ? 'text-white' : 'text-textMuted'}`}>
                          {p.nickname}
                        </span>
                        {p.isHost && (
                          <span
                            className="border-2 border-amber-400 px-1.5 py-0.5 text-[8px] font-black uppercase font-mono text-amber-300 tracking-widest"
                            style={{ boxShadow: '1px 1px 0px #f59e0b' }}
                          >
                            👑 Host
                          </span>
                        )}
                      </div>
                      <span className={`text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 font-mono ${isDisconnected ? 'text-rose-400' : 'text-emerald-400'}`}>
                        <span className={`w-1.5 h-1.5 inline-block ${isDisconnected ? 'bg-rose-400' : 'bg-emerald-400 animate-pulse'}`} />
                        {isDisconnected ? 'Disconnected' : 'Ready'}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Action button */}
            {me.isHost ? (
              <button
                onClick={startGame}
                className={`w-full border-4 ${mode.colorClass} bg-transparent ${mode.textClass} font-black font-mono uppercase tracking-widest py-4 text-sm transition-all cursor-pointer hover:-translate-y-1 hover:translate-x-1 active:translate-y-0 active:translate-x-0`}
                style={{ boxShadow: `5px 5px 0px ${mode.shadowColor}` }}
              >
                ▶ Start Session
              </button>
            ) : (
              <div
                className="w-full border-4 border-white/20 bg-transparent font-mono uppercase tracking-widest py-4 text-xs text-textMuted text-center flex items-center justify-center gap-3"
                style={{ boxShadow: '3px 3px 0px rgba(255,255,255,0.05)' }}
              >
                <svg className="animate-spin h-4 w-4 text-textMuted" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Waiting for host to launch...
              </div>
            )}
          </div>

          {/* RIGHT — Album cluster, same as home page */}
          <div className="hidden md:flex flex-col items-center justify-center">
            <AlbumCluster />
          </div>
        </div>
      </div>
    </div>
  )
}
