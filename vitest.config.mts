import { defineConfig } from 'vitest/config';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const configDirectory = dirname(fileURLToPath(import.meta.url));
const requireFromFrontend = createRequire(resolve(configDirectory, './frontend/package.json'));

function resolveNextModule(specifier: string): string {
  const candidates = [
    resolve(configDirectory, './node_modules', `${specifier}.js`),
    resolve(configDirectory, './frontend/node_modules', `${specifier}.js`)
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? requireFromFrontend.resolve(specifier);
}

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(configDirectory, './frontend/src'),
      'next/headers': resolveNextModule('next/headers'),
      'next/navigation': resolveNextModule('next/navigation')
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    hookTimeout: 60_000,
    testTimeout: 60_000
  }
});
