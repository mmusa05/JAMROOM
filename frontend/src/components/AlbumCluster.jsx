import { useEffect, useRef, useState } from 'react'
import { searchSongs } from '../lib/api.js'

// Popular, recognizable English pop/rock/hip-hop — the point is that clicking
// a circle plays something people actually know, not a generic mood
// compilation cover.
const seedQueries = [
  'Taylor Swift', 'Dua Lipa', 'The Weeknd', 'Bruno Mars',
  'Imagine Dragons', 'Coldplay', 'Foo Fighters', 'Queen',
  'Drake', 'Kendrick Lamar', 'Eminem', 'Kanye West',
]

const positions = [
  { top: '2%', left: '52%', size: 110 },
  { top: '0%', left: '78%', size: 88 },
  { top: '8%', left: '16%', size: 74 },
  { top: '24%', left: '30%', size: 84 },
  { top: '28%', left: '64%', size: 124 },
  { top: '20%', left: '92%', size: 78 },
  { top: '48%', left: '4%', size: 82 },
  { top: '52%', left: '22%', size: 92 },
  { top: '54%', left: '56%', size: 100 },
  { top: '46%', left: '84%', size: 86 },
  { top: '78%', left: '10%', size: 80 },
  { top: '78%', left: '40%', size: 88 },
]

// A phone-width container can't fit 12 circles at desktop sizing without
// them overlapping into an unreadable mess — fewer, smaller circles, in a
// much shorter box, drawing from the same loaded tracks as the desktop set.
const mobilePositions = [
  { top: '0%', left: '46%', size: 62 },
  { top: '2%', left: '78%', size: 50 },
  { top: '16%', left: '10%', size: 54 },
  { top: '30%', left: '58%', size: 68 },
  { top: '24%', left: '90%', size: 44 },
  { top: '54%', left: '28%', size: 58 },
  { top: '60%', left: '2%', size: 46 },
  { top: '72%', left: '66%', size: 56 },
]

export default function AlbumCluster() {
  const [tracks, setTracks] = useState([])
  const [playingId, setPlayingId] = useState(null)
  const audioRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const results = await Promise.all(seedQueries.map((q) => searchSongs(q)))
      if (cancelled) return
      // Bias toward the top few results (Deezer ranks by relevance) rather
      // than the full 15, so this lands on the actual hit/official version
      // instead of an obscure remix or live cut buried further down.
      const picked = results
        .map((list) => list.slice(0, 3))
        .filter((list) => list.length > 0)
        .map((list) => list[Math.floor(Math.random() * list.length)])
        .sort(() => Math.random() - 0.5)
        .slice(0, positions.length)
      setTracks(picked)
    }

    load()
    return () => {
      cancelled = true
      audioRef.current?.pause()
    }
  }, [])

  function toggle(track) {
    if (!track.previewUrl) return

    if (playingId === track.trackId) {
      audioRef.current?.pause()
      setPlayingId(null)
      return
    }

    audioRef.current?.pause()
    const audio = new Audio(track.previewUrl)
    audio.play().catch(() => {})
    audio.onended = () => setPlayingId(null)
    audioRef.current = audio
    setPlayingId(track.trackId)
  }

  if (tracks.length === 0) return <div className="w-full h-[220px] md:h-[520px]" />

  function renderBubble(track, pos) {
    const isPlaying = playingId === track.trackId
    return (
      <button
        key={track.trackId}
        onClick={() => toggle(track)}
        title={`${track.title} — ${track.artist}`}
        className={`absolute rounded-full overflow-hidden border-2 transition-all duration-300 ${
          isPlaying ? 'border-accent scale-110' : 'border-border hover:scale-105 hover:border-accent/60'
        }`}
        style={{ top: pos.top, left: pos.left, width: pos.size, height: pos.size }}
      >
        {track.albumArtUrl ? (
          <img src={track.albumArtUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-surfaceRaised" />
        )}
        {isPlaying && (
          <div className="absolute inset-0 bg-bg/40 flex items-center justify-center">
            <span className="w-3 h-3 rounded-full bg-accent animate-pulse" />
          </div>
        )}
      </button>
    )
  }

  return (
    <>
      {/* Mobile: fewer, smaller circles in a much shorter box */}
      <div className="relative w-full h-[220px] md:hidden">
        {tracks.slice(0, mobilePositions.length).map((track, i) => renderBubble(track, mobilePositions[i]))}
      </div>

      {/* Desktop: unchanged from before */}
      <div className="relative w-full h-[520px] hidden md:block">
        {tracks.map((track, i) => renderBubble(track, positions[i % positions.length]))}
      </div>
    </>
  )
}
