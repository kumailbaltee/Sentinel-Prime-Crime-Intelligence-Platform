/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,jsx,ts,tsx}',
    './public/index.html'
  ],
  theme: {
    extend: {
      colors: {
        // Sentinel Prime — light professional palette (slate + indigo)
        surface: {
          DEFAULT: '#ffffff',
          sunken: '#f8fafc',
          muted: '#f1f5f9',
          border: '#e2e8f0',
          strong: '#cbd5e1'
        },
        brand: {
          DEFAULT: '#4338ca',
          hover: '#3730a3',
          active: '#312e81',
          soft: 'rgba(67, 56, 202, 0.08)',
          medium: 'rgba(67, 56, 202, 0.16)',
          border: 'rgba(67, 56, 202, 0.30)'
        },
        ink: {
          DEFAULT: '#0f172a',
          secondary: '#475569',
          muted: '#64748b',
          inverse: '#ffffff'
        },
        state: {
          danger: '#dc2626',
          success: '#16a34a',
          warning: '#b45309',
          info: '#2563eb',
          purple: '#7c3aed',
          teal: '#0891b2'
        }
      },
      fontFamily: {
        display: ['Rajdhani', 'Inter', 'sans-serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.06)',
        raised: '0 4px 12px rgba(15, 23, 42, 0.08)',
        popover: '0 12px 32px rgba(15, 23, 42, 0.12)'
      }
    }
  },
  plugins: []
};
