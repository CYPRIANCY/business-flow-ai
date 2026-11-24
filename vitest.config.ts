import path from 'node:path';
import { defineConfig } from 'vitest/config';

const sharedAliases = {
  '@': path.resolve(import.meta.dirname, '.'),
  '@client': path.resolve(import.meta.dirname, 'client/src'),
  '@server': path.resolve(import.meta.dirname, 'server/src'),
};

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias: sharedAliases },
        test: {
          name: 'server',
          globals: true,
          environment: 'node',
          include: ['server/tests/**/*.test.ts'],
        },
      },
      {
        resolve: { alias: sharedAliases },
        test: {
          name: 'client',
          globals: true,
          environment: 'jsdom',
          include: ['client/src/**/*.test.{ts,tsx}'],
          setupFiles: ['./client/src/test-setup.ts'],
        },
      },
    ],
  },
});
