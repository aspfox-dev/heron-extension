import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import { resolve } from 'path';
import manifest from './manifest.json';

export default defineConfig({
  plugins: [
    react(),
    crx({ manifest }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    // Target Chrome 120+ — all MV3 APIs we use are available there
    target: 'chrome120',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    // CRXJS reads all entry points (popup, options, background, content scripts)
    // directly from manifest.json — no need to duplicate them in rollupOptions.
  },
  // Vitest config lives here so we don't need a separate vitest.config.ts
  test: {
    globals: false,
    environment: 'jsdom',
    setupFiles: ['src/__tests__/setup.ts'],
    typecheck: {
      tsconfig: './tsconfig.test.json',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/__tests__/**', 'src/**/*.d.ts'],
    },
  },
});
