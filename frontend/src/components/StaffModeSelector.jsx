import React, { useState } from 'react'

const modes = [
  { id: 'GuessTheSong', label: 'Guess the Song', shadowColor: '#f59e0b', hoverBg: 'hover:bg-[#f59e0b]/10' },
  { id: 'MusicalConfessions', label: 'Musical Confessions', shadowColor: '#f43f5e', hoverBg: 'hover:bg-[#f43f5e]/10' },
  { id: 'WhoPickedIt', label: 'Who Picked It?', shadowColor: '#8b5cf6', hoverBg: 'hover:bg-[#8b5cf6]/10' },
  { id: 'GuessTheAlbum', label: 'Guess the Album', shadowColor: '#10b981', hoverBg: 'hover:bg-[#10b981]/10' },
]

export default function StaffModeSelector({ onSelect }) {
  const [hoveredId, setHoveredId] = useState(null)

  return (
    <div className="flex flex-col gap-2.5 md:gap-4 w-full max-w-md select-none">
      {modes.map((mode) => {
        const isHovered = hoveredId === mode.id
        return (
          <button
            key={mode.id}
            onClick={() => onSelect(mode.id)}
            onMouseEnter={() => setHoveredId(mode.id)}
            onMouseLeave={() => setHoveredId(null)}
            className={`relative group text-left px-4 py-2.5 md:px-6 md:py-3.5 border-4 bg-transparent ${mode.hoverBg} text-white font-mono text-sm md:text-lg font-black uppercase tracking-wider transform transition-all duration-150 hover:translate-x-3 hover:-translate-y-1 active:translate-x-0 active:translate-y-0 cursor-pointer`}
            style={{
              boxShadow: isHovered ? `6px 6px 0px ${mode.shadowColor}` : '4px 4px 0px rgba(255,255,255,0.2)',
              borderColor: isHovered ? mode.shadowColor : 'white',
            }}
          >
            {/* Retro select cursor/pointer */}
            <span 
              className={`absolute -left-5 md:-left-7 top-1/2 -translate-y-1/2 text-base md:text-xl transition-all duration-150 ${
                isHovered ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'
              }`}
              style={{ color: mode.shadowColor }}
            >
              ▶
            </span>
            {mode.label}
          </button>
        )
      })}
    </div>
  )
}
