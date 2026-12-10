const parser = require('@typescript-eslint/parser');

module.exports = [{
    files: ['src/**/*.ts', 'prisma/**/*.ts', 'scripts/**/*.cjs', 'test/**/*.cjs'],
    languageOptions: {parser, ecmaVersion: 2022},
    rules: {
        'no-async-promise-executor': 'error', 'no-constant-binary-expression': 'error',
        'no-dupe-else-if': 'error', 'no-dupe-keys': 'error', 'no-fallthrough': 'error',
        'no-self-assign': 'error', 'no-unreachable': 'error', 'valid-typeof': 'error',
    },
}];
