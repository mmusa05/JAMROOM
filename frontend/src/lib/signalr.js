import * as signalR from '@microsoft/signalr'

let connection = null

// Retries forever while the page is open instead of giving up after the
// default 0s/2s/10s/30s sequence (~42s total). A minimized/backgrounded tab
// can have its timers throttled enough to miss the server's keep-alive
// window, so we need reconnect attempts to keep going indefinitely rather
// than stopping permanently.
const retryPolicy = {
  nextRetryDelayInMilliseconds: (retryContext) => {
    const delays = [0, 2000, 5000, 10000]
    return delays[retryContext.previousRetryCount] ?? 15000
  },
}

export function getConnection() {
  if (!connection) {
    connection = new signalR.HubConnectionBuilder()
      .withUrl('/gamehub')
      .withAutomaticReconnect(retryPolicy)
      .build()

    // withAutomaticReconnect only retries while the connection is in the
    // "Reconnecting" state. If it ever fully closes (e.g. the automatic
    // reconnect handler itself errors out, or the connection closes before
    // reconnect logic engages), fall back to manually restarting it so the
    // user doesn't get stuck until a full page refresh.
    connection.onclose(() => {
      attemptManualRestart()
    })
  }
  return connection
}

function attemptManualRestart(delayMs = 2000) {
  if (!connection) return
  setTimeout(async () => {
    if (!connection || connection.state !== signalR.HubConnectionState.Disconnected) return
    try {
      await connection.start()
    } catch {
      attemptManualRestart(Math.min(delayMs * 2, 15000))
    }
  }, delayMs)
}

export async function ensureConnected() {
  const conn = getConnection()
  if (conn.state === signalR.HubConnectionState.Disconnected) {
    await conn.start()
  }
  return conn
}
