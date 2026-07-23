import { useState, useEffect, useRef } from 'react'

export default function ChatPanel({ messages, onSend, placeholder = 'Say something…', mode = 'Chat', className = 'h-[320px]' }) {
  const [text, setText] = useState('')
  const messagesEndRef = useRef(null)
  const [isFocused, setIsFocused] = useState(false)

  function submit(e) {
    e.preventDefault()
    if (!text.trim()) return
    onSend(text.trim())
    setText('')
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  return (
    <div 
      className={`flex flex-col border-4 border-white bg-transparent font-mono uppercase relative ${className}`}
      style={{
        boxShadow: '4px 4px 0px rgba(255,255,255,0.2)'
      }}
    >
      {/* Header */}
      <div className="border-b-4 border-white px-4 py-3 flex items-center justify-between z-10">
        <span className="text-xs uppercase tracking-widest text-textMuted font-bold">
          {mode === 'Guess' ? 'Room Guesses' : mode === 'Hint' ? 'Hints & Chat' : 'Lobby Chat'}
        </span>
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
      </div>

      {/* Messages List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin">
        {messages.map((m) => {
          const isCorrect = m.type === 'GuessCorrect'
          const isBlocked = m.type === 'MessageBlocked'
          const isSystem = m.type === 'System' || m.playerNickname === 'System'
          
          return (
            <div 
              key={m.id} 
              className={`flex items-start gap-2.5 animate-fade-in-up ${
                isCorrect || isBlocked ? 'justify-center my-1' : ''
              }`}
            >
              {!isCorrect && !isBlocked && !isSystem && (
                <div className="w-8 h-8 border-2 border-white flex items-center justify-center text-xs font-bold shrink-0">
                  {m.playerNickname.substring(0, 2).toUpperCase()}
                </div>
              )}
              
              <div className="flex-1 min-w-0">
                {isCorrect ? (
                  <div className="border-4 border-amber-500 bg-amber-500/10 px-4 py-2 text-center text-xs font-black text-amber-400" style={{ boxShadow: '2px 2px 0px #f59e0b' }}>
                    🎉 {m.playerNickname} guessed correctly!
                  </div>
                ) : isBlocked ? (
                  <div className="border-4 border-rose-500 bg-rose-500/10 px-4 py-2 text-center text-xs font-black text-rose-400" style={{ boxShadow: '2px 2px 0px #f43f5e' }}>
                    🚫 {m.playerNickname}'s message was hidden — too revealing
                  </div>
                ) : isSystem ? (
                  <div className="text-textFaint text-xs italic text-center py-1 font-bold">
                    {m.text}
                  </div>
                ) : (
                  <div className="border-2 border-white/20 bg-white/5 px-3 py-2 text-sm text-slate-300 inline-block max-w-[85%] break-words">
                    <span className="text-white font-black text-xs block mb-1">{m.playerNickname}</span>
                    {m.text}
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {messages.length === 0 && (
          <div className="text-textFaint text-xs italic text-center mt-12 px-4 font-bold">
            {placeholder}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Footer Form */}
      <form onSubmit={submit} className="flex border-t-4 border-white p-2 gap-2 bg-transparent">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={mode === 'Guess' ? 'SUBMIT GUESS…' : mode === 'Hint' ? 'WRITE HINT…' : 'MESSAGE ROOM…'}
          className="flex-1 bg-transparent border-4 border-white px-4 py-2 text-sm outline-none text-white focus:border-amber-500 transition-all font-bold"
          style={{
            borderColor: isFocused ? '#f59e0b' : 'white',
            boxShadow: isFocused ? '2px 2px 0px #f59e0b' : 'none'
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
        />
        <button 
          type="submit" 
          className="px-6 border-4 border-white hover:border-amber-500 hover:text-amber-400 bg-transparent text-white font-black text-xs transition-colors cursor-pointer uppercase tracking-wider"
        >
          Send
        </button>
      </form>
    </div>
  )
}
