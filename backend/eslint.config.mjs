import { defineConfig, globalIgnores } from 'eslint/config';
import nextTypeScript from 'eslint-config-next/typescript';

// Reuse the workspace TypeScript ESLint baseline without Next.js page rules.
export default defineConfig([
  ...nextTypeScript,
  {
    rules: {
      '@next/next/no-html-link-for-pages': 'off',
      '@next/next/no-img-element': 'off'
    }
  },
  globalIgnores(['dist/**', 'node_modules/**'])
]);
