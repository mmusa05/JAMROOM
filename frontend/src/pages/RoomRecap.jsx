import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Scoreboard from '../components/Scoreboard.jsx'
import FloatingAlbums from '../components/FloatingAlbums.jsx'

// Confession lines
const confessionLines = [
  "Vulnerability comes at a cost — but it's always worth it.",
  'Every confession made this room a little more honest.',
  "Turns out everyone's got a song they're embarrassed about. Good.",
  'Secrets sound better with a soundtrack.',
  "You showed up as yourselves tonight. That's rare.",
  "Some of these confessions are staying in this room. Some already left.",
  "The best playlists are made of things we're a little afraid to admit.",
  "Nobody's music taste survives this game unscathed. As it should be.",
  'That took guts. Also, great taste.',
  'This is what happens when a room decides to be honest for ten minutes.',
  'Somewhere in here, someone told the truth for the first time tonight.',
  'Every guilty pleasure just became a little less guilty.',
  "You can't un-hear a confession like that.",
  'The songs stay in your library. The stories stay in this room.',
  'Honesty sounds better with a bassline.',
  'A little vulnerability goes a long way — ask anyone who just confessed.',
  "Somebody's playlist just got a lot more interesting.",
  "This room knows a little more about each other than it did an hour ago.",
  "Confessing to strangers is easy. Confessing to friends? That's the real game.",
  "Every song here was somebody's secret once.",
  "You can tell a lot about a person by what they're embarrassed to admit they love.",
  "Nothing brings a room together like shared secrets and a decent aux cord.",
  "That's the sound of walls coming down, one chorus at a time.",
  "Vulnerability's expensive. Good music makes it worth the price.",
]

const modeLines = {
  GuessTheSong: [
    'Fast ears, faster fingers.',
    "Somebody's music trivia era just peaked.",
    'That was over before the chorus even hit.',
    'Quick reflexes, quicker guesses.',
    "The room's collective music IQ is showing.",
    'Round after round, somebody always knows it in three seconds flat.',
  ],
  GuessTheAlbum: [
    'Some albums reveal themselves slowly. So did this round.',
    'Patience paid off — literally.',
    'A little mystery goes a long way.',
    'The blur lifted. So did the guesswork.',
    'Some covers take longer to place than others.',
    "Every album's got a story hiding under the blur.",
  ],
  WhoPickedIt: [
    "Somebody's taste in music just got exposed.",
    "Turns out everyone's a little sneaky when there's points on the line.",
    "Nobody trusts anybody's music taste after this one.",
    'The best liars in this room also have the best playlists.',
    'Mischief managed. Scores updated.',
    'Somebody fooled the whole room. Respect.',
  ],
}

const modeColors = {
  GuessTheSong: '#f59e0b',
  MusicalConfessions: '#f43f5e',
  WhoPickedIt: '#8b5cf6',
  GuessTheAlbum: '#10b981',
}

function pickLine(mode) {
  const pool = mode === 'MusicalConfessions' ? confessionLines : modeLines[mode] || ['Good game.']
  return pool[Math.floor(Math.random() * pool.length)]
}

export default function RoomRecap({ room, me, players, connection }) {
  const navigate = useNavigate()
  const [line] = useState(() => pickLine(room.mode))
  const [busy, setBusy] = useState(false)
  const [hoveredButton, setHoveredButton] = useState(null)
  
  const isConfessions = room.mode === 'MusicalConfessions'
  const currentColor = modeColors[room.mode] || '#ef4444'

  async function playAgain() {
    setBusy(true)
    await connection.invoke('PlayAgain', room.code)
  }

  async function nextConfessionsRound() {
    setBusy(true)
    await connection.invoke('RestartGame', room.code)
  }

  // Sort players to find the top winners
  const sorted = [...players].sort((a, b) => b.score - a.score)
  const firstPlace = sorted[0]
  const secondPlace = sorted[1]
  const thirdPlace = sorted[2]

  return (
    <div className="min-h-screen px-6 py-12 bg-bgDeep text-text relative overflow-hidden flex flex-col justify-center items-center">
      <FloatingAlbums />

      {/* Mode Ambient Light */}
      <div 
        className="absolute w-96 h-96 rounded-full blur-[100px] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-20"
        style={{ backgroundColor: currentColor }}
      />

      <div className="max-w-3xl w-full relative z-10 text-center space-y-10 animate-fade-in-up">
        
        <div>
          <span className="text-[10px] uppercase font-mono tracking-widest font-semibold block mb-1" style={{ color: currentColor }}>
            Session Concluded
          </span>
          <h2 className="font-mono text-5xl font-black text-white uppercase select-none" style={{ textShadow: `4px 4px 0px ${currentColor}` }}>
            {isConfessions ? "Lounge Silence" : 'Room Recap'}
          </h2>
          <p className="text-textMuted font-mono uppercase text-sm mt-3 max-w-lg mx-auto">"{line}"</p>
        </div>

        {/* Override UI for Musical Confessions */}
        {isConfessions ? (
          <div 
            className="flex flex-col items-center justify-center text-center p-8 border-4 border-rose-500 max-w-xl mx-auto bg-transparent" 
            style={{ 
              boxShadow: '6px 6px 0px #f43f5e',
            }}
          >
            <div className="text-4xl mb-4 select-none">🤫</div>
            <p className="font-mono text-xl md:text-2xl font-black uppercase tracking-wider text-rose-400 mb-3 leading-snug">
              everyone associates secrets with music
            </p>
            <p className="font-mono text-sm md:text-base font-bold uppercase tracking-wide text-white leading-relaxed">
              make sure to keep others' secrets.
            </p>
            <div className="mt-6 w-16 h-1 bg-rose-500" />
            <p className="font-mono text-xs text-textMuted uppercase tracking-widest mt-5 leading-loose">
              The room falls quiet, and the secrets fade into memory. <br />
              What was confessed here remains here. Go in peace.
            </p>
          </div>
        ) : (
          <>
            {/* Podium Visualization */}
            {sorted.length > 0 && (
              <div className="flex items-end justify-center gap-6 py-6 max-w-lg mx-auto font-mono uppercase select-none">
                {/* 2nd Place Column */}
                {secondPlace && (
                  <div className="flex flex-col items-center flex-1">
                    <div 
                      className="w-full p-4 border-4 border-slate-400 text-center flex flex-col justify-between"
                      style={{
                        height: '110px',
                        boxShadow: '4px 4px 0px #94a3b8'
                      }}
                    >
                      <div className="text-[10px] text-textMuted font-bold">2ND</div>
                      <div className="text-xs font-black truncate text-slate-200 mt-2">{secondPlace.nickname}</div>
                      <div className="text-xs font-black text-slate-400 mt-1">{secondPlace.score} PTS</div>
                    </div>
                  </div>
                )}

                {/* 1st Place Column */}
                {firstPlace && (
                  <div className="flex flex-col items-center flex-1 z-10">
                    <div className="text-3xl mb-2 animate-bounce">👑</div>
                    <div 
                      className="w-full p-4 border-4 border-amber-500 text-center flex flex-col justify-between"
                      style={{
                        height: '150px',
                        boxShadow: '6px 6px 0px #f59e0b'
                      }}
                    >
                      <div className="text-[10px] text-amber-500 font-black">1ST</div>
                      <div className="text-sm font-black truncate text-amber-400 mt-2">{firstPlace.nickname}</div>
                      <div className="text-xs font-black text-amber-500 mt-1">{firstPlace.score} PTS</div>
                    </div>
                  </div>
                )}

                {/* 3rd Place Column */}
                {thirdPlace && (
                  <div className="flex flex-col items-center flex-1">
                    <div 
                      className="w-full p-4 border-4 border-amber-700 text-center flex flex-col justify-between"
                      style={{
                        height: '90px',
                        boxShadow: '4px 4px 0px #b45309'
                      }}
                    >
                      <div className="text-[10px] text-textMuted font-bold">3RD</div>
                      <div className="text-xs font-black truncate text-amber-700 mt-2">{thirdPlace.nickname}</div>
                      <div className="text-[10px] font-black text-amber-800 mt-1">{thirdPlace.score} PTS</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Detailed Leaderboard list underneath */}
            <div className="max-w-md mx-auto">
              <Scoreboard players={players} />
            </div>
          </>
        )}

        {/* Action Controls */}
        <div className="max-w-md mx-auto space-y-6 pt-4">
          {me.isHost ? (
            <button
              onClick={isConfessions ? nextConfessionsRound : playAgain}
              disabled={busy}
              onMouseEnter={() => setHoveredButton('play_again')}
              onMouseLeave={() => setHoveredButton(null)}
              className="relative w-full text-left px-8 py-5 border-4 bg-transparent text-white font-mono text-xl md:text-2xl font-black uppercase tracking-wider transform transition-all duration-150 hover:translate-x-3 hover:-translate-y-1 active:translate-x-0 active:translate-y-0 cursor-pointer disabled:opacity-60"
              style={{
                boxShadow: hoveredButton === 'play_again' ? `6px 6px 0px ${currentColor}` : '4px 4px 0px rgba(255,255,255,0.2)',
                borderColor: hoveredButton === 'play_again' ? currentColor : 'white',
              }}
            >
              <span 
                className={`absolute -left-8 top-1/2 -translate-y-1/2 text-2xl transition-all duration-150 ${
                  hoveredButton === 'play_again' ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'
                }`}
                style={{ color: currentColor }}
              >
                ▶
              </span>
              {isConfessions ? 'Next Confessions Round' : 'Play Again'}
            </button>
          ) : (
            <div 
              className="w-full text-center px-6 py-5 border-4 border-dashed border-white/20 font-mono text-sm text-textMuted uppercase tracking-wider"
            >
              Waiting for the host to start another session...
            </div>
          )}
          
          <button
            onClick={() => navigate('/')}
            onMouseEnter={() => setHoveredButton('back_home')}
            onMouseLeave={() => setHoveredButton(null)}
            className="font-mono text-lg font-bold uppercase tracking-wider text-textMuted hover:text-white transition-colors duration-150 flex items-center gap-2 cursor-pointer w-fit mx-auto"
          >
            <span style={{ color: hoveredButton === 'back_home' ? currentColor : 'inherit' }}>←</span> Back to Lounge
          </button>
        </div>
      </div>
    </div>
  )
}
