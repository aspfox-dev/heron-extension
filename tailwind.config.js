/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/popup/**/*.{ts,tsx}', './src/options/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Match GitHub's UI palette so the popup feels native
        'gh-canvas': '#0d1117',
        'gh-canvas-subtle': '#161b22',
        'gh-border': '#30363d',
        'gh-text': '#e6edf3',
        'gh-text-muted': '#7d8590',
        'gh-accent': '#58a6ff',
        'gh-success': '#3fb950',
        'gh-danger': '#f85149',
        'gh-warning': '#d29922',
        'gh-done': '#a371f7',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        mono: ['"SFMono-Regular"', 'Consolas', '"Liberation Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
