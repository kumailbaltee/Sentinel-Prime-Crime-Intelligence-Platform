/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          600: '#4f46e5',
        },
        dark: {
          300: '#0f0f35',
          400: '#0a0a2a',
        }
      },
    },
  },
  plugins: [],
}
