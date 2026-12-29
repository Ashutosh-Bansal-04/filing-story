import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// "npm run build" makes the normal site in dist/.
// "npm run build:single" makes one HTML file in dist-single/ that opens without a server.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist' },
  test: { environment: 'jsdom', include: ['tests/**/*.test.{js,jsx}'] },
}))
