import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
// `assets/` (card art) is served from the project root via publicDir so URLs look like /card_art/mvnt/<file>.
export default defineConfig({
  base: './',
  plugins: [react()],
  publicDir: path.resolve(__dirname, 'assets'),
  server: { port: 5173, fs: { allow: ['.'] } },
})
