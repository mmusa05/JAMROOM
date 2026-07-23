// Nickname is convenience, not identity — fine to persist across reloads.
// Session tokens are intentionally NOT persisted to disk: a refresh should
// mean "rejoin the room from scratch" (new token, normal join flow), not
// silently restore the exact same player. Keeping tokens in a plain in-memory
// map means they survive a mid-session reconnect (network blip — the page
// never reloaded, so this module is still the same instance) but are gone
// the moment the tab actually refreshes.
const NICKNAME_KEY = 'jamroom_nickname'
const tokensByRoom = new Map()

export function getNickname() {
  return localStorage.getItem(NICKNAME_KEY) || ''
}

export function setNickname(name) {
  localStorage.setItem(NICKNAME_KEY, name)
}

export function getSessionToken(roomCode) {
  return tokensByRoom.get(roomCode.toUpperCase()) || null
}

export function setSessionToken(roomCode, token) {
  tokensByRoom.set(roomCode.toUpperCase(), token)
}
