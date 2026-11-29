import { offlinePlugin } from '@marrow/skeleton/vite';
import { defineConfig } from 'vitest/config';

// Relative base so the built folder works on any static host, including a subfolder.
// The plugin writes sw.js, so the built game works with no network after the first visit.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [offlinePlugin({ name: 'ghastly-moves' })],
  // The page tests play whole stages and the proofs run hundreds of levels: give them room on a busy machine.
  test: { include: ['test/**/*.test.ts'], environment: 'node', testTimeout: 120_000 },
});
