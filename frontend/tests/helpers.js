// Shared setup for multi-player JAMROOM tests.

// Creates an isolated browser context (its own storage — the automated
// equivalent of "a different browser") pre-seeded with a nickname, so tests
// don't need to click through the name-entry form for every player.
// context.addInitScript runs before any page script on every navigation in
// this context, including the very first one, so it's already in
// localStorage by the time React mounts.
export async function newPlayer(browser, nickname) {
  const context = await browser.newContext()
  await context.addInitScript((name) => {
    localStorage.setItem('jamroom_nickname', name)
  }, nickname)
  const page = await context.newPage()
  return { context, page }
}

// Host flow: create a room in the given mode and return its room code.
// Reads the code from the URL (/room/CODE) rather than scraping the DOM —
// the DOM/copy is actively being restyled, but the URL shape is part of the
// routing contract and much less likely to change.
export async function createRoom(page, modeId, overrides = {}) {
  await page.goto(`/play/${modeId}`)
  await page.getByRole('button', { name: 'Host a New Room' }).click()

  const options = { maxPlayers: 8, numberOfRounds: 1, timerSeconds: 10, ...overrides }
  await page.getByLabel('Max Players').fill(String(options.maxPlayers))
  await page.getByLabel('Rounds').fill(String(options.numberOfRounds))
  const timerInput = page.getByLabel('Round Timer (s)')
  if (await timerInput.isEnabled()) {
    await timerInput.fill(String(options.timerSeconds))
  } // else: this mode hardcodes its own timer server-side (e.g. Guess the Album) — nothing to set

  await page.getByRole('button', { name: 'Open Lobby' }).click()
  await page.waitForURL(/\/room\/[A-Z0-9]+/)
  return page.url().split('/room/')[1]
}

// Joiner flow: go straight to the room URL, exactly like clicking a shared
// invite link. RoomRouter has no stored session token for a fresh context,
// so it calls JoinRoom automatically on mount.
export async function joinRoom(page, roomCode) {
  await page.goto(`/room/${roomCode}`)
}

export async function startGame(hostPage) {
  await hostPage.getByRole('button', { name: 'Start Session' }).click()
}
