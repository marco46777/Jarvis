
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import chat from './api/chat.js'

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))

  const apiLocal = {
    name: 'api-local',

    configureServer(server) {
      server.middlewares.use('/api/chat', async (req, res) => {
        res.status = (codigo) => {
          res.statusCode = codigo
          return res
        }

        res.send = (texto) => res.end(texto)

        try {
          let cuerpo = ''

          for await (const parte of req) cuerpo += parte

          req.body = JSON.parse(cuerpo || '{}')

          if (req.headers['content-type'] !== 'application/json') {
            return res.status(415).end()
          }


          await chat(req, res)
        } catch (e) {
          console.error(e)
          res.status(500).end()
        }
      })
    },
  }

  return {
    base: '/',
    plugins: [react(), apiLocal],
  }
})
