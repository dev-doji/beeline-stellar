import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { answer } from '../api/switch.js'

const page = (path) => fileURLToPath(new URL(path, import.meta.url))

/** On this computer, serve api/switch.js the way Vercel does, with the key from .keys/. */
const switchDesk = () => ({
  name: 'switch-desk',
  configureServer(server) {
    server.middlewares.use('/desk/switch', async (request, response) => {
      let text = ''
      for await (const chunk of request) text += chunk
      const file = page('../.keys/switch-sandbox.txt')
      const key = existsSync(file) ? readFileSync(file, 'utf8').trim() : ''
      let input
      try { input = JSON.parse(text) } catch { input = null }
      const [status, body] = await answer(input, key)
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    })
  }
})

export default defineConfig({
  plugins: [react(), switchDesk()],
  appType: 'mpa',
  server: { fs: { allow: ['..'] } },
  build: {
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { input: { home: page('index.html'), trade: page('trade/index.html') } }
  }
})
