import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import StaffModeSelector from '../components/StaffModeSelector.jsx'
import MusicalDoodlesBackground from '../components/MusicalDoodlesBackground.jsx'
import AlbumCluster from '../components/AlbumCluster.jsx'
import { getNickname, setNickname } from '../lib/session.js'

export default function Home() {
  const [nickname, setLocalNickname] = useState(getNickname())
  const [nameConfirmed, setNameConfirmed] = useState(!!getNickname())
  const navigate = useNavigate()

  function confirmName(e) {
    e.preventDefault()
    if (!nickname.trim()) return
    setNickname(nickname.trim())
    setNameConfirmed(true)
  }

  function selectMode(modeId) {
    navigate(`/play/${modeId}`)
  }

  if (!nameConfirmed) {
    return (
      <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-[#050000]">
        <MusicalDoodlesBackground />
        
        {/* Glow Effect behind the card */}
        <div className="absolute w-72 h-72 rounded-full bg-red-600/10 blur-[80px] z-0 animate-pulse" />
        
        <form 
          onSubmit={confirmName} 
          className="relative z-10 glass-panel-elevated rounded-3xl p-10 w-full max-w-md text-center border border-white/10 animate-fade-in-up"
        >
          <div className="mb-6 flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-red-600 to-amber-500 flex items-center justify-center shadow-accent-glow">
              <svg className="w-8 h-8 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
              </svg>
            </div>
          </div>
          
          <h1 className="font-mono text-4xl mb-2 tracking-wide font-black text-white uppercase" style={{ textShadow: '2px 2px 0px #ef4444' }}>
            JAMROOM<span className="text-red-500">.</span>
          </h1>
          <p className="text-textMuted text-sm mb-8">What should the room call you?</p>
          
          <div className="relative mb-6">
            <input
              autoFocus
              value={nickname}
              onChange={(e) => setLocalNickname(e.target.value)}
              placeholder="Enter your nickname..."
              maxLength={20}
              className="w-full glass-input rounded-2xl px-6 py-4 text-center text-lg outline-none placeholder:text-textFaint font-medium tracking-wide focus:border-red-500"
            />
          </div>
          
          <button 
            type="submit" 
            className="w-full bg-gradient-to-r from-red-600 to-amber-500 hover:from-amber-500 hover:to-red-600 text-white font-bold rounded-2xl py-4 transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.98] shadow-accent-glow cursor-pointer btn-glow"
          >
            Enter Lounge
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#050000] text-text px-8 py-12 flex flex-col justify-center">
      <MusicalDoodlesBackground />
      
      <div className="max-w-6xl mx-auto w-full relative z-10 animate-fade-in-up">
        {/* Simplified Logo Header — also the entry point to Jam Session */}
        <div className="mb-14 text-left">
          <button onClick={() => navigate('/play/JamSession')} className="group text-left bg-transparent p-0 border-0 cursor-pointer">
            <span
              className="inline-flex items-center gap-1.5 text-[10px] uppercase font-mono tracking-widest font-bold px-3 py-1 border-2 mb-3 transition-transform group-hover:scale-105"
              style={{ borderColor: '#0ea5e9', color: '#0ea5e9' }}
            >
              ♫ Click here to jam
            </span>
            <h1
              className="block font-mono text-6xl md:text-8xl tracking-tighter font-black text-white select-none transition-colors group-hover:text-sky-400"
              style={{ textShadow: '5px 5px 0px #ef4444' }}
            >
              JAMROOM<span className="text-red-500">.</span>
            </h1>
          </button>
        </div>

        {/* Options on the far left, decorative elements on the right */}
        <div className="grid md:grid-cols-[1.2fr_0.8fr] gap-12 items-center">
          <div className="space-y-4 flex flex-col items-start">
            <StaffModeSelector onSelect={selectMode} />
          </div>
          <div className="flex flex-col items-center justify-center">
            <AlbumCluster />
          </div>
        </div>
      </div>
    </div>
  )
}
