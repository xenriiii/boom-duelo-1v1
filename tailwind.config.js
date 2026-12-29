/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        charcoal: '#1A1B1E',
        panel: '#25272C',
        panelLight: '#2F3239',
        panelBeige: '#D9D3C7',
        safety: '#E85D04',
        safetyDark: '#B94600',
        cream: '#F4F1EA',
        muted: '#A39E93',
        wireRed: '#D62828',
        wireBlue: '#1D4ED8',
        wireMustard: '#E09F3E',
        wireGreen: '#2A9D8F',
      },
      fontFamily: {
        display: ['"Archivo Black"', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'monospace'],
      },
      boxShadow: {
        tactile: '0 4px 0 0 #0D0E10',
        tactileSm: '0 3px 0 0 #0D0E10',
        tactileOrange: '0 4px 0 0 #9A3B00',
        tactileRed: '0 4px 0 0 #8E1919',
        tactileGreen: '0 4px 0 0 #1B6B61',
        insetCase: 'inset 0 2px 6px rgba(0, 0, 0, 0.65)',
      },
    },
  },
  plugins: [],
};
