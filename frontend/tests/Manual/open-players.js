// Opens N fully isolated browser sessions side by side, for hands-on manual
// testing — NOT an automated test, nothing clicks anything for you. This is
// the scripted equivalent of "open 6 different browsers," minus actually
// needing 6 different browsers.
//
// Run with:  node tests/manual/open-players.js
// (not `playwright test` — this isn't a test file, it's a standalone script)

import { chromium } from '@playwright/test'

const BASE_URL = 'http://localhost:5173'
const PLAYER_NAMES = ['Player1', 'Player2', 'Player3', 'Player4', 'Player5', 'Player6']

async function main() {
  console.log(`Launching ${PLAYER_NAMES.length} isolated sessions...\n`)

  const browser = await chromium.launch({ headless: false })
  const sessions = []

  for (const name of PLAYER_NAMES) {
    // Each context is its own isolated "browser" — separate storage, so the
    // app sees these as genuinely different players, same as separate real
    // browsers would. Pre-seeding the nickname skips the name-entry form for
    // all of them so you land straight on the mode-select screen.
    const context = await browser.newContext()
    await context.addInitScript((nickname) => {
      localStorage.setItem('jamroom_nickname', nickname)
    }, name)

    const page = await context.newPage()
    await page.goto(BASE_URL)
    await page.evaluate((nickname) => {
      document.title = `${nickname} — JAMROOM`
    }, name)

    sessions.push({ name, context, page })
    console.log(`  ✓ ${name} ready`)
  }

  console.log('\nAll sessions are open — each is a fully independent player.')
  console.log('Note: these open as separate windows, not tabs in one window —')
  console.log("that's real browser-context isolation, same as separate")
  console.log('browsers. On Windows, Win+Z (Snap Layouts) tiles them quickly.')
  console.log('\nHave one player host a room, share the code, join with the')
  console.log('rest, and click around. Press Ctrl+C here (or just close the')
  console.log('browser) when you\'re done.\n')

  // Keep the script alive until the browser is closed one way or another —
  // this isn't a test that runs to completion, it's a session that stays
  // open for you to drive by hand.
  await new Promise((resolve) => {
    browser.on('disconnected', resolve)
    process.on('SIGINT', async () => {
      console.log('\nClosing...')
      await browser.close().catch(() => {})
      resolve()
    })
  })

  console.log('Session ended.')
}

main()
