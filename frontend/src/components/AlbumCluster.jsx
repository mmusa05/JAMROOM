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
  { top: '4%', left: '52%', size: 118 },
  { top: '0%', left: '78%', size: 96 },
  { top: '28%', left: '30%', size: 88 },
  { top: '32%', left: '64%', size: 132 },
  { top: '58%', left: '22%', size: 96 },
  { top: '60%', left: '58%', size: 106 },
  { top: '80%', left: '42%', size: 92 },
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

  if (tracks.length === 0) return <div className="hidden md:block w-full h-[420px]" />

  return (
    <div className="relative w-full h-[420px] hidden md:block">
      {tracks.map((track, i) => {
        const pos = positions[i % positions.length]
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
      })}
    </div>
  )
}
