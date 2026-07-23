import { useState, useEffect, useRef } from 'react'
import { searchSongs } from '../lib/api.js'

export default function SongSearchPicker({ onPick, buttonLabel = 'Choose this song' }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(null)
  const [searching, setSearching] = useState(false)
  const debounceRef = useRef(null)

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([])
      setSearching(false)
      return
    }
    
    setSearching(true)
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      const r = await searchSongs(query)
      setResults(r)
      setSearching(false)
    }, 400)
    
    return () => clearTimeout(debounceRef.current)
  }, [query])

  return (
    <div className="glass-panel border border-white/5 rounded-2xl overflow-hidden shadow-glass">
      {/* Search Input Box */}
      <div className="relative border-b border-white/5">
        <span className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-textMuted">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tracks, artists, genres..."
          className="w-full bg-white/5 pl-12 pr-4 py-4 text-base outline-none text-white placeholder:text-textFaint focus:bg-white/10 transition-colors"
        />
        {searching && (
          <span className="absolute inset-y-0 right-4 flex items-center text-accent">
            <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          </span>
        )}
      </div>

      {/* Results Container */}
      <div className="max-h-64 overflow-y-auto divide-y divide-white/5 bg-black/10">
        {results.map((track) => {
          const isSelected = selected?.trackId === track.trackId
          return (
            <button
              key={track.trackId}
              onClick={() => setSelected(track)}
              className={`w-full flex items-center gap-4 px-5 py-3 text-left hover:bg-white/5 transition-all ${
                isSelected ? 'bg-accent/10 border-l-4 border-accent' : ''
              }`}
            >
              {track.albumArtUrl ? (
                <img src={track.albumArtUrl} alt="" className="w-10 h-10 rounded-lg object-cover shadow-md shrink-0 transition-transform duration-300 group-hover:scale-105" />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/5 flex items-center justify-center shrink-0">
                  🎵
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className={`text-sm truncate font-semibold ${isSelected ? 'text-accent' : 'text-white'}`}>{track.title}</div>
                <div className="text-xs text-textMuted truncate font-light mt-0.5">{track.artist}</div>
              </div>
              
              {isSelected && (
                <div className="w-5 h-5 rounded-full bg-accent/20 border border-accent/40 flex items-center justify-center">
                  <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                </div>
              )}
            </button>
          )
        })}
        {results.length === 0 && query.trim().length > 1 && !searching && (
          <div className="px-5 py-6 text-center text-sm text-textFaint">No tracks found. Try a different search!</div>
        )}
        {query.trim().length <= 1 && (
          <div className="px-5 py-8 text-center text-sm text-textFaint font-light">Type at least 2 characters to search Deezer library...</div>
        )}
      </div>

      {/* Selection Drawer */}
      {selected && (
        <div className="p-5 border-t border-white/5 bg-white/5 animate-fade-in-up">
          <div className="flex items-center gap-3 mb-4">
            {selected.albumArtUrl && (
              <img src={selected.albumArtUrl} alt="" className="w-12 h-12 rounded-xl object-cover border border-white/10" />
            )}
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-mono tracking-wider text-accent font-semibold">Selected Choice</span>
              <div className="text-sm font-bold text-white truncate">{selected.title}</div>
              <div className="text-xs text-textMuted truncate">{selected.artist}</div>
            </div>
          </div>
          
          <button
            onClick={() => onPick(selected)}
            className="w-full bg-gradient-to-r from-accent to-amber-500 hover:from-amber-400 hover:to-accent text-bgDeep font-bold rounded-xl py-3 transition-all duration-300 transform hover:scale-[1.01] shadow-accent-glow cursor-pointer btn-glow text-center text-sm"
          >
            {buttonLabel}
          </button>
        </div>
      )}
    </div>
  )
}
