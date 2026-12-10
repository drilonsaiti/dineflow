const parser = require('@typescript-eslint/parser');
const hooks = require('eslint-plugin-react-hooks');
const next = require('@next/eslint-plugin-next');

module.exports = [
    {ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts']},
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {parser, ecmaVersion: 2022, parserOptions: {ecmaFeatures: {jsx: true}}},
        plugins: {'@next/next': next, 'react-hooks': hooks},
        rules: {
            ...next.configs.recommended.rules,
            'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn',
            'no-async-promise-executor': 'error', 'no-constant-binary-expression': 'error',
            'no-dupe-keys': 'error', 'no-unreachable': 'error',
        },
    },
];
