import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    // Force the test env regardless of the caller's shell. With
    // NODE_ENV=production, RTL falls back to react-dom/test-utils.production,
    // where React.act is missing, and ~19 tests fail.
    env: { NODE_ENV: 'test' },
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['**/node_modules/**', '**/e2e/**', '**/dist/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/**/__tests__/**',
        'src/test/**',
        'src/**/*.d.ts',
        'src/app/**/layout.tsx',
        'src/app/**/page.tsx',
        'src/workers/**',
      ],
      // Ratchet floors set just below current coverage (≈23% stmts / 24% lines)
      // so this fails on regression without blocking unrelated work. Raise
      // these as coverage improves — never lower them.
      thresholds: {
        statements: 22,
        branches: 16,
        functions: 15,
        lines: 23,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
