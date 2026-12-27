import tseslint from 'typescript-eslint'

export default [{ ignores: ['out/**', 'release/**'] }, ...tseslint.configs.recommended]
