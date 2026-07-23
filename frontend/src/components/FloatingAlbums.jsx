// Decorative, slowly drifting and orbiting glowing ambient circles for the background
export default function FloatingAlbums() {
  const orbs = [
    { color: 'from-amber-500/10 to-transparent', top: '10%', left: '15%', size: 'w-80 h-80', delay: '0s', duration: '28s' },
    { color: 'from-violet-600/10 to-transparent', top: '55%', left: '8%', size: 'w-[450px] h-[450px]', delay: '2s', duration: '35s' },
    { color: 'from-emerald-500/10 to-transparent', top: '15%', left: '70%', size: 'w-[380px] h-[380px]', delay: '1s', duration: '32s' },
    { color: 'from-rose-500/10 to-transparent', top: '65%', left: '75%', size: 'w-96 h-96', delay: '4s', duration: '24s' },
    { color: 'from-purple-500/10 to-transparent', top: '40%', left: '45%', size: 'w-[300px] h-[300px]', delay: '3s', duration: '40s' },
  ]

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      {orbs.map((orb, i) => (
        <div
          key={i}
          className={`absolute rounded-full bg-gradient-to-br ${orb.color} blur-[100px] animate-orbit`}
          style={{
            top: orb.top,
            left: orb.left,
            width: orb.size.split(' ')[0].replace('w-', ''),
            height: orb.size.split(' ')[1].replace('h-', ''),
            animationDelay: orb.delay,
            animationDuration: orb.duration,
          }}
        />
      ))}
    </div>
  )
}
