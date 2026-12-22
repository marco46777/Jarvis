
const MODELO = 'gemini-3.8-flash'

export default async function handler(req, res) {
  const { GEMINI_API_KEY } = process.env

  // Solo aceptar solicitudes POST
  if (req.method !== 'POST') {
    return res.status(405).end()
  }

  // Comprobar que exista la clave de Gemini
  if (!GEMINI_API_KEY) {
    return res.status(500).send('API Key no configurada')
  }

  const { sistema, mensajes, formato } = req.body || {}

  // Validar los datos recibidos
  if (
    !Array.isArray(mensajes) ||
    JSON.stringify(req.body).length > 30000
  ) {
    return res.status(400).end()
  }

  const pedir = () => fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': GEMINI_API_KEY
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: sistema }]
        },
        contents: mensajes.map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }]
        })),
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: formato
        }
      })
    }
  )

  let r = await pedir()

  if (r.status === 503) {
    await new Promise((ok) => setTimeout(ok, 1500))
    r = await pedir()
  }

  if (!r.ok) {
    console.error('Error de Gemini:', r.status, await r.text())
    return res.status(502).send('Error al consultar Gemini')
  }

  const datos = await r.json()

  const texto = datos.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')

  if (!texto) {
    return res.status(502).end()
  }

  res.setHeader('Content-Type', 'application/json')
  return res.status(200).send(texto)
}
