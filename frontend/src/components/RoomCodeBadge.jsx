import { useState } from 'react'

// Shown inside every mode's header so the invite code stays reachable once
// you've left the lobby — someone who drops out can rejoin with it, and you
// can pull a friend in mid-session.
export default function RoomCodeBadge({ code, color = '#f59e0b' }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      onClick={copy}
      title="Copy room code — share it so people can join or rejoin"
      className="shrink-0 border-4 px-3 py-1.5 font-mono text-center cursor-pointer hover:scale-105 active:scale-95 transition-transform"
      style={{ borderColor: color, boxShadow: `3px 3px 0px ${color}` }}
    >
      <span className="block text-[8px] uppercase tracking-widest font-bold text-textFaint leading-tight">
        {copied ? 'Copied!' : 'Room Code'}
      </span>
      <span className="block text-base font-black tracking-[0.2em] leading-tight" style={{ color }}>
        {code}
      </span>
    </button>
  )
}
