import React from 'react'

// Simple recognizable sketchy path representations for the doodles
const doodleSVGs = {
  guitar1: ( // Electric Guitar
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M6 18c-1.5-1.5-1-3.5 1-5.5.5-.5 1-1.5.5-2S6 9 6.5 8.5 8 8.5 8.5 9s1.5 0 2-.5 1.5-2.5 1-4c2 2 4 2.5 5.5 1s.5-3 1.5-3.5L22 2l-1.5 3.5c-.5 1-2 0-3.5 1.5M11.5 11.5L20 3M10 14c.5 1 0 2-1 2s-2-.5-2-1 .5-2 2-2M18.5 4.5l1.5 1.5M17 3l1.5 1.5" />
    </svg>
  ),
  guitar2: ( // Acoustic Guitar
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M9.5 14.5c-1.8-1.8-1.5-4 .5-6 .5-.5 1-1.5.5-2S9 5 9.5 4.5 11 4.5 11.5 5s1.5 0 2-.5 1.5-2.5 1-4c2 2 4 2.5 5.5 1s.5-3 1.5-3.5L22 2l-1.5 3.5c-.5 1-2 0-3.5 1.5" />
      <path d="M12 12l8-8" />
      <circle cx="10" cy="14" r="1.5" />
      <path d="M7 17c-2 0-3.5-1.5-3.5-3s1.5-3.5 3.5-3.5c1.5 0 2.5.5 3 1.5" />
      <path d="M6.5 17.5c-1.5 1.5-1 3.5 1 5.5s4 2.5 5.5 1 1.5-2.5 0-4" />
    </svg>
  ),
  note1: ( // Double Eighth Note
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M9 18V5l12-1v13" />
      <path d="M9 9l12-1" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="17" r="3" />
    </svg>
  ),
  note2: ( // Single Eighth Note
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M9 18V5l8 2v4l-8-2" />
      <circle cx="6" cy="18" r="3" />
    </svg>
  ),
  clef: ( // Treble Clef
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M12 22V5c0-2 1.5-3 3-3s2 1.5 2 2.5c0 2-3 2.5-5 4C9 10.5 7 13 7 15.5c0 2.5 2 4.5 4.5 4.5s4-1.5 4-3.5c0-1.5-1-2.5-2.5-2.5S10.5 15 10.5 16s1 1.5 2 1.5" />
    </svg>
  ),
  headphones: ( // Headphones
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M3 14c0-4.97 4.03-9 9-9s9 4.03 9 9" />
      <path d="M2 14h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H2v-7zm18 0h2v7h-2a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z" />
    </svg>
  ),
  cassette: ( // Cassette Tape
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <rect x="5" y="8" width="14" height="8" rx="1" />
      <circle cx="8.5" cy="12" r="1.5" />
      <circle cx="15.5" cy="12" r="1.5" />
      <path d="M10 14h4" />
    </svg>
  ),
  record: ( // Vinyl Record
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2.5" />
      <circle cx="12" cy="12" r="0.5" />
    </svg>
  ),
  piano: ( // Piano Keys
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M7 4v16M11 4v16M15 4v16M19 4v16" />
      <path d="M9 4v10h1.5V4M13 4v10h1.5V4M17 4v10h1.5V4" />
    </svg>
  ),
  microphone: ( // Microphone
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <rect x="9" y="2" width="6" height="10" rx="3" />
      <path d="M5 10c0 3.9 3.1 7 7 7s7-3.1 7-7M12 17v4M9 21h6" />
    </svg>
  ),
  speaker: ( // Speaker Box
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <circle cx="12" cy="7" r="2.5" />
      <circle cx="12" cy="15" r="4" />
      <circle cx="12" cy="15" r="1.5" />
    </svg>
  ),
  drum: ( // Snare Drum
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <ellipse cx="12" cy="7" rx="8" ry="3" />
      <path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7" />
      <path d="M4 12c1 1 3 1.5 8 1.5s7-.5 8-1.5" />
      <path d="M2 5l7 6M22 5l-7 6" />
    </svg>
  ),
  star: ( // Sparkle / Star
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z" />
    </svg>
  ),
  lightning: ( // Lightning Bolt
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
    </svg>
  )
}

const DOODLES_DATA = [
  { type: 'guitar1', top: '8%', left: '4%', size: 54, rot: '15deg', dx: '12px', dy: '-8px', dd: '9s', sd: '0.38s' },
  { type: 'note1', top: '18%', left: '22%', size: 36, rot: '-10deg', dx: '-6px', dy: '10px', dd: '7s', sd: '0.32s' },
  { type: 'headphones', top: '4%', left: '46%', size: 44, rot: '5deg', dx: '8px', dy: '12px', dd: '11s', sd: '0.42s' },
  { type: 'cassette', top: '14%', left: '68%', size: 48, rot: '22deg', dx: '-10px', dy: '-8px', dd: '13s', sd: '0.35s' },
  { type: 'star', top: '6%', left: '88%', size: 32, rot: '0deg', dx: '6px', dy: '6px', dd: '6s', sd: '0.28s' },
  
  { type: 'clef', top: '38%', left: '3%', size: 46, rot: '-15deg', dx: '9px', dy: '-11px', dd: '8s', sd: '0.4s' },
  { type: 'lightning', top: '30%', left: '16%', size: 34, rot: '25deg', dx: '-5px', dy: '9px', dd: '7.5s', sd: '0.25s' },
  { type: 'speaker', top: '42%', left: '92%', size: 50, rot: '12deg', dx: '11px', dy: '7px', dd: '12s', sd: '0.45s' },
  
  { type: 'piano', top: '68%', left: '2%', size: 58, rot: '8deg', dx: '-12px', dy: '8px', dd: '14s', sd: '0.41s' },
  { type: 'microphone', top: '56%', left: '18%', size: 40, rot: '-20deg', dx: '7px', dy: '-7px', dd: '9.5s', sd: '0.34s' },
  { type: 'guitar2', top: '64%', left: '80%', size: 54, rot: '-12deg', dx: '-9px', dy: '11px', dd: '10.5s', sd: '0.39s' },
  { type: 'note2', top: '72%', left: '93%', size: 38, rot: '18deg', dx: '8px', dy: '-8px', dd: '8.5s', sd: '0.31s' },
  
  { type: 'drum', top: '88%', left: '8%', size: 52, rot: '8deg', dx: '10px', dy: '-10px', dd: '11.5s', sd: '0.43s' },
  { type: 'record', top: '90%', left: '28%', size: 48, rot: '-5deg', dx: '-7px', dy: '7px', dd: '9s', sd: '0.36s' },
  { type: 'star', top: '82%', left: '56%', size: 34, rot: '15deg', dx: '7px', dy: '9px', dd: '7s', sd: '0.29s' },
  { type: 'headphones', top: '86%', left: '84%', size: 44, rot: '-8deg', dx: '-9px', dy: '-8px', dd: '10s', sd: '0.4s' },
  
  { type: 'clef', top: '24%', left: '48%', size: 40, rot: '10deg', dx: '8px', dy: '8px', dd: '9s', sd: '0.37s' },
  { type: 'note1', top: '50%', left: '52%', size: 36, rot: '-5deg', dx: '-6px', dy: '-6px', dd: '8s', sd: '0.33s' },
  { type: 'lightning', top: '78%', left: '44%', size: 32, rot: '15deg', dx: '7px', dy: '-6px', dd: '6.5s', sd: '0.27s' },
]

export default function MusicalDoodlesBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none">
      {DOODLES_DATA.map((doodle, idx) => {
        const svgElement = doodleSVGs[doodle.type]
        if (!svgElement) return null

        return (
          <div
            key={idx}
            className="absolute animate-doodle-drift text-red-500/15"
            style={{
              top: doodle.top,
              left: doodle.left,
              width: `${doodle.size}px`,
              height: `${doodle.size}px`,
              '--drift-x': doodle.dx,
              '--drift-y': doodle.dy,
              '--drift-dur': doodle.dd,
              '--rot': doodle.rot,
            }}
          >
            <div
              className="w-full h-full animate-doodle-shake"
              style={{
                '--rot': doodle.rot,
                '--shake-dur': doodle.sd,
              }}
            >
              {svgElement}
            </div>
          </div>
        )
      })}
    </div>
  )
}
