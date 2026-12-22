const MODELO = 'gemini-3.5-flash-lite'

// Límite temporal por instancia
const solicitudes = new Map()
const LIMITE = 10
const VENTANA = 60 * 1000

export default async function handler(req, res) {
  const { GEMINI_API_KEY } = process.env

  if (req.method !== 'POST') {
    return res.status(405).end()
  }

  if (!GEMINI_API_KEY) {
    return res.status(500).send('API Key no configurada')
  }

  // Identificar IP
  const ip = req.headers['x-forwarded-for']
    ?.split(',')[0]?.trim() || 'desconocida'

  const ahora = Date.now()
  const registro = solicitudes.get(ip)

  if (registro && ahora - registro.inicio < VENTANA) {
    if (registro.total >= LIMITE) {
      return res.status(429).send('Demasiadas solicitudes. Intenta más tarde.')
    }

    registro.total++
  } else {
    solicitudes.set(ip, {
      inicio: ahora,
      total: 1
    })
  }

  const { sistema, mensajes, formato } = req.body || {}

  // Validar información
  if (
    !Array.isArray(mensajes) ||
    mensajes.length === 0 ||
    mensajes.length > 20 ||
    typeof sistema !== 'string' ||
    typeof formato !== 'object' ||
    formato === null ||
    JSON.stringify(req.body).length > 30000 ||
    mensajes.some(m =>
      !m ||
      typeof m.content !== 'string' ||
      !['user', 'assistant', 'model'].includes(m.role)
    )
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

        // Gemini utiliza "user" y "model", no "assistant"
        contents: mensajes.map(m => ({
          role: m.role === 'assistant' ? 'model' : m.role,
          parts: [{ text: m.content }]
        })),

        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: formato
        }
      })
    }
  )

  try {
    let r = await pedir()

    if (r.status === 503) {
      await new Promise(ok => setTimeout(ok, 1500))
      r = await pedir()
    }

    if (!r.ok) {
      const errorGemini = await r.text()
      console.error('Error de Gemini:', r.status, errorGemini)
return res.status(502).json({
  error: 'Error al consultar Gemini',
  detalle: errorGemini
})
    }

    const datos = await r.json()

    const texto = datos.candidates?.[0]?.content?.parts
      ?.map(p => p.text || '')
      .join('')

    if (!texto) {
      console.error('Gemini no devolvió contenido:', datos)
      return res.status(502).end()
    }

    res.setHeader('Content-Type', 'application/json')
    return res.status(200).send(texto)

  } catch (error) {
    console.error('Error:', error)
    return res.status(500).send('Error interno del servidor')
  }
}
