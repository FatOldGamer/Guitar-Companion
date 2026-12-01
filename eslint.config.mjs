import tsParser from '@typescript-eslint/parser';

export default [
  {
    files: ['src/**/*.{js,mjs,ts}', 'desktop/**/*.cjs'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 20],
    },
  },
  {
    files: ['src/**/*.ts'],
    languageOptions: { parser: tsParser },
  },
  {
    files: ['src/core/**/*.{js,mjs,ts}'],
    rules: {
      'no-restricted-globals': ['error', {
        globals: ['document', 'window', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB', 'fetch'],
        checkGlobalObject: true,
      }],
    },
  },
];
