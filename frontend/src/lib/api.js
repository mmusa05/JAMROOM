export async function searchSongs(query) {
  if (!query || query.trim().length < 2) return []
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`)
  if (!res.ok) return []
  return res.json()
}

// Returns { configured, results } — configured is false if the server has no
// YouTube API key set up yet, distinct from a real error or an empty result.
export async function searchYouTube(query) {
  if (!query || query.trim().length < 2) return { configured: true, results: [] }
  const res = await fetch(`/api/youtubesearch?q=${encodeURIComponent(query)}`)
  if (!res.ok) return { configured: true, results: [] }
  return res.json()
}
