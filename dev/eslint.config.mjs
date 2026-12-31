// What lint holds the code to. Style is Prettier's; this is for mistakes, and for the rules of the restructure
// (docs/specs/_archive/2026-12-30-monitor-structure/SPEC.md), which are added as the code comes to meet them.
import js from '@eslint/js'
import globals from 'globals'

const rules = {
  ...js.configs.recommended.rules,
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
  'no-var': 'error',
  'no-sparse-arrays': 'off', // a table with a hole in it is written so on purpose
  'no-regex-spaces': 'off',
  'no-useless-assignment': 'off', // a name given its value before a loop that sets it says what it is
  'preserve-caught-error': 'off', // the message is carried on; whoever reads it is a person
  'prefer-const': ['error', { destructuring: 'all' }],
  eqeqeq: ['error', 'always', { null: 'ignore' }],
}
export default [
  { ignores: ['**/vendor/**', '**/node_modules/**', '.builder/**'] },
  {
    files: ['monitor/**/*.mjs', 'dev/**/*.mjs', 'app/**/*.test.mjs'],
    languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    rules,
  },
  {
    files: ['app/**/*.js'],
    languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: globals.browser },
    rules,
  },
  // what is formatted so far: markup and paths in a string are one line, however long — a break in them would be drawn
  {
    files: ['app/**/*.{js,mjs}', 'monitor/**/*.mjs', 'dev/**/*.mjs'],
    rules: {
      'max-len': [
        'error',
        { code: 120, ignoreStrings: true, ignoreTemplateLiterals: true, ignoreRegExpLiterals: true },
      ],
      'max-lines': ['error', 800],
    },
  },
]
