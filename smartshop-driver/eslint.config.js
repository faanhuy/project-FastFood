import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // App dùng ConfirmDialog/useConfirm; tránh hộp thoại native khó style và không dịch được.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.object.name='window'][callee.property.name='confirm']",
          message: 'Dùng ConfirmDialog/useConfirm thay cho window.confirm.',
        },
        {
          selector:
            "CallExpression[callee.object.name='window'][callee.property.name='alert']",
          message: 'Dùng toast hoặc ConfirmDialog thay cho window.alert.',
        },
      ],
    },
  },
])
