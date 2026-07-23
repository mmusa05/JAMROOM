/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: '#0A0814',
        bgDeep: '#040308',
        surface: 'rgba(20, 16, 36, 0.65)',
        surfaceRaised: 'rgba(30, 24, 54, 0.85)',
        accent: '#F59E0B',
        rose: '#F43F5E',
        modeSong: '#F59E0B',
        modeWho: '#8B5CF6',
        modeAlbum: '#10B981',
        text: '#F3F4F6',
        textMuted: '#9CA3AF',
        textFaint: '#4B5563',
        border: 'rgba(255, 255, 255, 0.08)',
        borderAccent: 'rgba(245, 158, 11, 0.3)',
      },
      fontFamily: {
        serif: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      boxShadow: {
        glass: '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
        'glass-glow': '0 8px 32px 0 rgba(139, 92, 246, 0.15)',
        'accent-glow': '0 0 20px 2px rgba(245, 158, 11, 0.45)',
        'rose-glow': '0 0 20px 2px rgba(244, 63, 94, 0.45)',
        'purple-glow': '0 0 20px 2px rgba(139, 92, 246, 0.45)',
        'teal-glow': '0 0 20px 2px rgba(16, 185, 129, 0.45)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0) rotate(0deg)' },
          '50%': { transform: 'translateY(-15px) rotate(3deg)' }
        },
        orbit: {
          '0%': { transform: 'rotate(0deg) translateX(20px) rotate(0deg)' },
          '100%': { transform: 'rotate(360deg) translateX(20px) rotate(-360deg)' }
        },
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(15px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        equalizer: {
          '0%, 100%': { height: '8px' },
          '50%': { height: '28px' }
        }
      },
      animation: {
        float: 'float 8s ease-in-out infinite',
        orbit: 'orbit 25s linear infinite',
        'spin-slow': 'spin 12s linear infinite',
        'fade-in-up': 'fade-in-up 0.5s ease-out forwards',
        'equalizer-1': 'equalizer 0.8s ease-in-out infinite',
        'equalizer-2': 'equalizer 0.6s ease-in-out infinite 0.1s',
        'equalizer-3': 'equalizer 0.9s ease-in-out infinite 0.2s',
        'equalizer-4': 'equalizer 0.7s ease-in-out infinite 0.15s',
      }
    }
  },
  plugins: []
}
