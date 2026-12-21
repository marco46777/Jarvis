// Función de Vercel: la clave de Gemini vive aquí, nunca en el navegador
const MODELO = 'gemini-3.8-flash'

export default async function handler(req, res) {
  const { GEMINI_API_KEY, JARVIS_ACCESO } = process.env
  if (req.method !== 'POST') return res.status(405).end()
  if (!GEMINI_API_KEY || !JARVIS_ACCESO) return res.status(500).end()
  if (req.headers['x-acceso'] !== JARVIS_ACCESO) return res.status(401).end()

  const { sistema, mensajes, formato } = req.body || {}
  if (!Array.isArray(mensajes) || JSON.stringify(req.body).length > 30000) return res.status(400).end()

  const pedir = () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sistema }] },
      contents: mensajes.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] })),
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: formato },
    }),
  })
  let r = await pedir()
  if (r.status === 503) { // Google saturado: un reintento
    await new Promise((ok) => setTimeout(ok, 1500))
    r = await pedir()
  }
  if (!r.ok) {
    console.error(r.status, await r.text())
    return res.status(502).send(`(Google respondió ${r.status})`)
  }
  const datos = await r.json()
  const texto = datos.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('')
  if (!texto) return res.status(502).end()
  res.setHeader('Content-Type', 'application/json')
  res.status(200).send(texto)
}