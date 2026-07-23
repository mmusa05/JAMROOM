export default function BlurReveal({ albumArtUrl, blurPercent = 100, size = 300 }) {
  const blurPx = (blurPercent / 100) * 24
  
  return (
    <div className="relative mx-auto flex items-center justify-center" style={{ width: size + 40, height: size + 20 }}>
      {/* Vinyl record container sliding out behind */}
      <div 
        className="absolute rounded-full bg-black/90 border-[10px] border-neutral-900 flex items-center justify-center shadow-lg transition-all duration-700"
        style={{
          width: size - 10,
          height: size - 10,
          right: blurPercent === 0 ? '-10px' : '20px',
          zIndex: 0,
          transform: blurPercent === 0 ? 'rotate(180deg)' : 'rotate(0deg)'
        }}
      >
        {/* Vinyl center groove lines */}
        <div className="w-full h-full rounded-full border border-neutral-800/40 flex items-center justify-center relative">
          <div className="w-1/2 h-1/2 rounded-full border-2 border-neutral-800/40 flex items-center justify-center">
            <div className="w-1/2 h-1/2 rounded-full border border-neutral-800/40 flex items-center justify-center">
              {/* Record label */}
              <div className="w-8 h-8 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-black" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Album Cover / Sleeve */}
      <div 
        className="relative overflow-hidden rounded-2xl glass-panel border border-white/10 z-10 transition-all duration-500 flex items-center justify-center"
        style={{ 
          width: size, 
          height: size,
          boxShadow: `0 20px 40px rgba(0,0,0,0.6), 0 0 30px rgba(245, 158, 11, ${0.1 + (1 - blurPercent / 100) * 0.4})`
        }}
      >
        {albumArtUrl ? (
          <img
            src={albumArtUrl}
            alt=""
            className="w-full h-full object-cover transition-[filter] duration-500 ease-out"
            style={{ filter: `blur(${blurPx}px)` }}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-white/5 to-white/10 animate-pulse flex flex-col items-center justify-center gap-3">
            <svg className="w-10 h-10 text-white/20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
            <span className="text-[10px] text-textFaint font-mono uppercase tracking-widest">Awaiting Pick</span>
          </div>
        )}

        {/* Glossy overlay on the sleeve */}
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-white/10 pointer-events-none z-20" />
        
        {/* Dynamic Border highlights */}
        <div className="absolute inset-0 border border-white/5 rounded-2xl pointer-events-none z-20" />
      </div>
    </div>
  )
}
