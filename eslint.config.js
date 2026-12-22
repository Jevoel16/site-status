import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['dist/', '.claude/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['public/theme.js'],
    languageOptions: { globals: { document: 'readonly', localStorage: 'readonly', Element: 'readonly' } },
  }
);
