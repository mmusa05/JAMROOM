export default function Scoreboard({ players }) {
  const sorted = [...players].sort((a, b) => b.score - a.score)
  
  return (
    <div className="w-full border-4 border-white p-6 font-mono uppercase bg-transparent" style={{ boxShadow: '4px 4px 0px rgba(255,255,255,0.2)' }}>
      <div className="flex items-center justify-between mb-4 border-b-4 border-white pb-3">
        <div className="text-xs uppercase tracking-widest text-textMuted font-black">Leaderboard</div>
        <span className="text-[10px] border-2 border-white px-2 py-0.5 font-bold text-textMuted">
          {players.length} Players
        </span>
      </div>
      
      <ul className="space-y-3">
        {sorted.map((p, i) => {
          const isFirst = i === 0
          const isSecond = i === 1
          const isThird = i === 2
          const isOffline = p.isConnected === false
          
          let nameColor = 'text-white'
          let scoreColor = 'text-textMuted'
          let borderColor = 'white'
          let shadowColor = 'rgba(255,255,255,0.1)'
          
          if (isFirst) {
            borderColor = '#f59e0b'
            shadowColor = '#f59e0b'
            nameColor = 'text-amber-400 font-black'
            scoreColor = 'text-amber-400'
          } else if (isSecond) {
            borderColor = '#94a3b8'
            shadowColor = '#94a3b8'
            nameColor = 'text-slate-200 font-bold'
            scoreColor = 'text-slate-200'
          } else if (isThird) {
            borderColor = '#b45309'
            shadowColor = '#b45309'
            nameColor = 'text-amber-600 font-bold'
            scoreColor = 'text-amber-600'
          }

          // Disconnected overrides rank styling — being offline matters more
          // right now than where they placed.
          if (isOffline) {
            borderColor = 'rgba(255,255,255,0.15)'
            shadowColor = 'transparent'
            nameColor = 'text-textFaint line-through decoration-1'
            scoreColor = 'text-textFaint'
          }
          
          return (
            <li 
              key={p.id} 
              className={`flex items-center justify-between p-3 border-4 transition-all duration-150 ${isOffline ? 'opacity-50' : ''}`}
              style={{
                borderColor: borderColor,
                boxShadow: `2px 2px 0px ${shadowColor}`
              }}
            >
              <div className="flex items-center gap-3">
                {/* Rank Badge */}
                <div className={`w-6 h-6 border-2 flex items-center justify-center text-xs font-bold font-mono ${
                  isFirst ? 'border-amber-500 text-amber-400' :
                  isSecond ? 'border-slate-400 text-slate-200' :
                  isThird ? 'border-amber-700 text-amber-600' : 'border-white text-white'
                }`}>
                  {i + 1}
                </div>
                
                <span className={`text-sm truncate max-w-[120px] uppercase font-bold ${nameColor}`}>
                  {p.nickname}
                  {p.isHost && (
                    <span className="ml-1 text-amber-300" title="Host">👑</span>
                  )}
                </span>
                {isOffline && (
                  <span className="text-[8px] border border-textFaint px-1 py-0.5 text-textFaint tracking-widest shrink-0">
                    OFFLINE
                  </span>
                )}
              </div>
              <span className={`font-mono font-black text-sm ${scoreColor}`}>
                {p.score} PTS
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
