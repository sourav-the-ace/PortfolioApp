/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B1210',
        panel: '#101B18',
        panel2: '#152420',
        line: '#22332D',
        mint: '#3FE0A5',
        gain: '#3FE0A5',
        loss: '#F2545B',
        muted: '#7C9189',
        paper: '#EAF3EF',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'monospace'],
        body: ['"Inter"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
