// Uso: node servidor.mjs UNA-CLAVE-LARGA
// Solo recibe y muestra avisos: no responde, no guarda en disco, no ejecuta nada.
import http from 'node:http'

const CLAVE = process.argv[2]
if (!CLAVE || CLAVE.length < 16) throw new Error('Use una clave de al menos 16 caracteres')
const APP = 'http://localhost:5173'
let mensajes = []
let id = Date.now()
let recientes = []

const limpiar = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, max)

http.createServer((req, res) => {
  const fin = (codigo, cuerpo = '') => { res.statusCode = codigo; res.end(cuerpo) }
  const url = new URL(req.url, 'http://x')
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)

  if (req.method === 'GET' && url.pathname === '/mensajes') {
    if (!local || req.headers.host !== 'localhost:3001' || req.headers.origin !== APP) return fin(403)
    res.setHeader('Access-Control-Allow-Origin', APP)
    return fin(200, JSON.stringify(mensajes.filter((m) => m.id > Number(url.searchParams.get('desde')))))
  }

  if (req.method !== 'POST' || url.pathname !== '/mensaje') return fin(404)
  if (req.headers['x-clave'] !== CLAVE) return fin(401)
  recientes = recientes.filter((t) => Date.now() - t < 60000)
  if (recientes.push(Date.now()) > 20) return fin(429)

  let cuerpo = ''
  req.on('data', (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy() })
  req.on('end', () => {
    try {
      const { de, texto } = JSON.parse(cuerpo)
      mensajes = [...mensajes, { id: ++id, de: limpiar(de, 40), texto: limpiar(texto, 500) }].slice(-20)
      fin(204)
    } catch { fin(400) }
  })
}).listen(3001, '0.0.0.0')