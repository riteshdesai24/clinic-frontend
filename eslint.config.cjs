module.exports = [{
    files: ['src/**/*.ts'],
    languageOptions: { parser: require('@typescript-eslint/parser') },
    rules: {
        'no-debugger': 'error',
        'no-dupe-keys': 'error',
        'no-duplicate-case': 'error',
        'no-eval': 'error',
        'no-unsafe-finally': 'error',
        'no-unreachable': 'error',
        'no-self-assign': 'error',
        'no-constant-binary-expression': 'error',
        'no-cond-assign': 'error',
        'no-async-promise-executor': 'error',
        'use-isnan': 'error'
    }
}];
