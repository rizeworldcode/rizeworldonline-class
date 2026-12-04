/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        rize: {
          orange: '#F15A24',
          orangeLight: '#FF7544',
          green: '#2E7D32',
          greenLight: '#43A047',
          blue: '#0066FF',
          blueDark: '#0052D4',
          gold: '#FFC107',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Poppins', 'Plus Jakarta Sans', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
