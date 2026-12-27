import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import packageInfo from './package.json'

export default defineConfig({
  main: { build: { externalizeDeps: { exclude: ['zod', 'parse5'] } } },
  preload: {
    build: {
      rollupOptions: {
        input: { index: 'src/preload/index.ts', credentials: 'src/preload/credentials.ts' },
      },
    },
  },
  renderer: {
    define: { __KRAJ_VERSION__: JSON.stringify(packageInfo.version) },
    build: { minify: true, assetsInlineLimit: 1600 },
    plugins: [react(), tailwind()],
    server: {
      host: '127.0.0.1',
      headers: {
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws://127.0.0.1:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      },
    },
  },
})
