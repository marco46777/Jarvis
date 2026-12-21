import { useState, useRef, useEffect } from 'react'
import orbe from './orbe.gif'
import { excel, pdf } from './documentos'
import './App.css'
import './extra.css'

const ordenes = ['¿Qué tengo hoy?', '¿Qué hora es?', 'Ayúdeme a organizar mi día']
const CARAS = { bien: '😊', neutral: '🙂', cansado: '😴', estresado: '😣', triste: '😔', molesto: '😠' }
const EJEMPLOS = [['Hacer un PDF', 'Hazme un PDF sobre '], ['Crear un Excel', 'Hazme un Excel de '], ['Ver un video', 'Pon un video de '], ['Organizar mi día', 'Ayúdeme a organizar mi día']]
const texto_ = { type: 'string' }
const lista = (items) => ({ type: 'array', items })
const FORMATO = {
  type: 'object',
  required: ['respuesta', 'eventos', 'documento', 'busqueda', 'tareas', 'animo'],
  properties: {
    respuesta: texto_,
    tareas: lista(texto_),
    animo: { type: 'string', enum: ['bien', 'neutral', 'cansado', 'estresado', 'triste', 'molesto'] },
    busqueda: { type: ['object', 'null'], required: ['sitio', 'consulta'], properties: { sitio: { type: 'string', enum: ['youtube', 'google'] }, consulta: texto_ } },
    eventos: lista({ type: 'object', required: ['fecha', 'hora', 'titulo'], properties: { fecha: texto_, hora: texto_, titulo: texto_ } }),
    documento: { type: ['object', 'null'], required: ['titulo', 'texto', 'columnas', 'filas'], properties: { titulo: texto_, texto: texto_, columnas: lista(texto_), filas: lista(lista({ type: ['string', 'number'] })) } },
  },
}
const hoy = () => new Date().toLocaleDateString('sv-SE')
const hora = () => new Date().toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
const instrucciones = (agenda) => `Eres Jarvis, mayordomo cálido, natural y con humor discreto. Trata de "señor" sin repetirlo demasiado. Responde en español.
Ayudas con cualquier tema: estudio, programación, matemáticas, redacción, cocina, ideas. Razona con cuidado, responde directo y amplía solo si te lo piden.
Si faltan datos para hacer bien una tarea, haz una pregunta concreta. No inventes; si no sabes o es algo reciente que no puedes consultar, dilo y sugiere decir "busca ...".
"eventos": solo citas que el usuario pida agendar (fecha AAAA-MM-DD, hora HH:MM); si no, [].
"documento": solo si pide un Excel o PDF y ya tienes los datos; si no, null. No agregues filas de totales.
"busqueda": la app SÍ puede abrir YouTube y Google. Si el usuario pide buscar, ver u oír algo, o ir a esos sitios, llénala con lo que quiere (usa la conversación para entender "esa búsqueda"); si no, null. Nunca digas que no puedes abrirlos ni le pidas repetir la orden.
En "documento": "texto" es el documento completo, escrito como lo haría una persona culta: introducción, secciones con títulos que empiecen por "## ", párrafos fluidos que conecten ideas, listas con "- " solo cuando ayuden, y un cierre. Sin frases de relleno ni tono robótico.
Tablas ("columnas" y "filas") SOLO si el usuario pide tabla o Excel, o son cuentas y cifras; en investigaciones e informes deja ambas en [].
Si pide agendar un plan que tú propusiste o que él pega, pon en "eventos" cada actividad con la fecha de hoy salvo que diga otra, y dile que pulse Agendar.
"tareas": pendientes nuevos que el usuario pida anotar; si no, [].
"animo": estimación según su último mensaje; "neutral" si no es claro. Adapta tu tono; si parece estar muy mal, acompáñalo con cuidado y sugiérele buscar apoyo.
Hoy es ${hoy()} y son las ${hora()}. Agenda: ${JSON.stringify(agenda)}`

// "busca ...", "envíame un video de ...", "abre YouTube"
function buscar(orden) {
  const t = orden.toLowerCase().normalize('NFD').replace(/\u0301/g, '').normalize('NFC')
    .replace(/^(oye[, ]+)?(jarvis[, ]+)?/, '').replace(/[.?!]+$/, '').trim()
  if (/^(abre|abreme|abrir|dirigete|ve|vete|entra|llevame)( a| al| en)? y\w{0,3}tube$/.test(t))
    return { consulta: 'la página principal', sitio: 'YouTube', enlace: 'https://www.youtube.com' }
  const m = t.match(/^(busca(?:me|r)?|busque(?:me)?|pon(?:me|ga|game)?|reproduce|reproduzca|envia(?:me)?|manda(?:me)?|muestra(?:me)?|abre(?:me)?|dirigete|ve|quiero ver|quiero escuchar)\s+(.+)$/)
  if (!m) return null
  const [, verbo, resto] = m
  const esVideo = /\bvideos?\b|cancion|musica|y\w{0,3}tube/.test(resto) || /^(reprod|quiero escuchar)/.test(verbo)
  if (!/^bus/.test(verbo) && !esVideo) return null
  const consulta = resto
    .replace(/\b(a |en )?(y\w{0,3}tube|google|internet)\b/, '').trim()
    .replace(/^(un |unos |el |los )?videos? (de |sobre )?/, '').trim()
  const base = esVideo ? 'https://www.youtube.com/results?search_query=' : 'https://www.google.com/search?q='
  return { consulta, sitio: esVideo ? 'YouTube' : 'Google', enlace: base + encodeURIComponent(consulta) }
}

function leerAgenda() {
  try { return JSON.parse(localStorage.getItem('agenda')) || [] } catch { return [] }
}

export default function App() {
  const [mensajes, setMensajes] = useState([{ de: 'jarvis', texto: 'Buenas, señor. ¿Cómo va su día y en qué le ayudo?' }])
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [escuchando, setEscuchando] = useState(false)
  const [agenda, setAgenda] = useState(leerAgenda)
  const [voces, setVoces] = useState([])
  const [voz, setVoz] = useState('')
  const [tareas, setTareas] = useState(() => { try { return JSON.parse(localStorage.getItem('tareas')) || [] } catch { return [] } })
  const [animo, setAnimo] = useState('neutral')
  const fin = useRef(null)
  useEffect(() => { localStorage.setItem('tareas', JSON.stringify(tareas)) }, [tareas])

  useEffect(() => { localStorage.setItem('agenda', JSON.stringify(agenda)) }, [agenda])
  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [mensajes])

  useEffect(() => {
    const cargar = () => {
      const es = window.speechSynthesis?.getVoices().filter((v) => v.lang.startsWith('es')) || []
      setVoces(es)
      const hombre = es.find((v) => /gonzalo|jorge|alvaro|álvaro|pablo|raul|raúl|diego|juan|carlos/i.test(v.name))
      setVoz((actual) => actual || (hombre || es[0])?.name || '')
    }
    cargar()
    window.speechSynthesis?.addEventListener('voiceschanged', cargar)
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', cargar)
  }, [])

  // Avisos del teléfono: solo se muestran; nunca llegan al modelo ni ejecutan nada
  const ultimo = useRef(0)
  const avisar = useRef(null)
  avisar.current = (m) => decir(`Señor, tiene un mensaje de ${m.de}.`, { aviso: m.texto })
  useEffect(() => {
    if (window.location.hostname !== 'localhost') return // los avisos solo funcionan en su equipo
    const id = setInterval(async () => {
      try {
        const res = await fetch(`http://localhost:3001/mensajes?desde=${ultimo.current}`)
        for (const m of await res.json()) {
          if (m.id <= ultimo.current) continue
          ultimo.current = m.id
          avisar.current(m)
        }
      } catch { /* servidor apagado */ }
    }, 4000)
    return () => clearInterval(id)
  }, [])

  function decir(respuesta, extra = {}) {
    setMensajes((m) => [...m, { de: 'jarvis', texto: respuesta, ...extra }])
    const u = new SpeechSynthesisUtterance(respuesta)
    u.voice = voces.find((v) => v.name === voz) || null
    u.lang = u.voice?.lang || 'es-CO'
    u.pitch = 0.85
    u.rate = 0.97
    window.speechSynthesis?.speak(u)
  }

  async function enviar(orden) {
    const limpio = orden.trim()
    if (!limpio || ocupado) return
    setMensajes((m) => [...m, { de: 'yo', texto: limpio }])
    setTexto('')
    if (/toda la (conve|charla)|(pdf|documento).*(conve|charla)|(conve\w*|charla).*pdf/i.test(limpio)) {
      const charla = mensajes.filter((m) => m.aviso === undefined).map((m) => `${m.de === 'yo' ? 'Usted' : 'Jarvis'}: ${m.texto}`).join('\n\n')
      return decir('Aquí tiene la conversación completa, señor.', { doc: { titulo: 'Conversación con Jarvis', texto: charla, columnas: [], filas: [] } })
    }
    if (/^¿?\s*qué hora es\s*[?.]*$/i.test(limpio)) return decir(`Son las ${hora()}, señor.`)
    const b = buscar(limpio)
    if (b) {
      window.open(b.enlace, '_blank', 'noopener')
      return decir(`Aquí tiene "${b.consulta}" en ${b.sitio}, señor.`, { enlace: b.enlace })
    }
    // Solo preguntas cortas; "agenda esto ..." pasa a la IA
    if (/^¿?\s*(qué tengo( para)? hoy|(cuál es |dime |muéstrame )?(mi |el )?(itinerario|agenda)( de hoy| para hoy)?)\s*[?.]*$/i.test(limpio)) {
      const dia = agenda.filter((e) => e.fecha === hoy()).sort((a, b) => a.hora.localeCompare(b.hora))
      return decir(dia.length ? `Hoy tiene: ${dia.map((e) => `${e.hora}, ${e.titulo}`).join('; ')}.` : 'No tiene nada anotado para hoy, señor. ¿Desea agendar algo?')
    }
    setOcupado(true)
    try {
      const historial = mensajes.filter((m) => m.aviso === undefined).slice(-10)
        .map((m) => ({ role: m.de === 'yo' ? 'user' : 'assistant', content: m.texto }))
      const acceso = localStorage.getItem('acceso') || window.prompt('Clave de acceso de Jarvis') || ''
      localStorage.setItem('acceso', acceso)
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-acceso': acceso },
        body: JSON.stringify({ sistema: instrucciones(agenda), formato: FORMATO, mensajes: [...historial, { role: 'user', content: limpio }] }),
      })
      if (res.status === 401) localStorage.removeItem('acceso')
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`)
      const r = await res.json()
      const eventos = (r.eventos || []).filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.fecha) && /^\d{2}:\d{2}$/.test(e.hora) && e.titulo)
      if (r.animo) setAnimo(r.animo)
      if (r.tareas?.length) setTareas((t) => [...t, ...r.tareas.map((titulo) => ({ titulo, hecha: false }))])
      let enlace
      if (r.busqueda?.consulta) {
        const base = r.busqueda.sitio === 'youtube' ? 'https://www.youtube.com/results?search_query=' : 'https://www.google.com/search?q='
        enlace = base + encodeURIComponent(r.busqueda.consulta)
        window.open(enlace, '_blank', 'noopener')
      }
      decir(r.respuesta, { eventos, enlace, doc: r.documento?.filas?.length || r.documento?.texto ? r.documento : null })
    } catch (e) {
      decir(`No pude consultar mi cerebro, señor. Error: ${e.message}`)
    } finally {
      setOcupado(false)
    }
  }

  function agendar(i) {
    setAgenda((a) => [...a, ...mensajes[i].eventos])
    setMensajes((m) => m.map((x, j) => (j === i ? { ...x, eventos: [] } : x)))
  }

  function escuchar() {
    const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Reconocimiento) return decir('Este navegador no permite dictado. Use Chrome o Edge, o escriba su orden.')
    window.speechSynthesis?.cancel() // para que no se escuche a sí mismo
    const r = new Reconocimiento()
    r.lang = 'es-CO'
    r.interimResults = true
    let dicho = ''
    let fallo = ''
    r.onresult = (e) => {
      dicho = Array.from(e.results, (x) => x[0].transcript).join('')
      setTexto(dicho) // se ve mientras habla
    }
    r.onerror = (e) => { fallo = e.error }
    r.onend = () => {
      setEscuchando(false)
      if (dicho) return enviar(dicho)
      const causas = {
        'not-allowed': 'El micrófono está bloqueado. Permítalo en el icono junto a la dirección.',
        'audio-capture': 'No encuentro ningún micrófono, señor.',
        network: 'El servicio de dictado no responde. Revise su internet o pruebe en Chrome o Edge.',
        'no-speech': 'No alcancé a oírlo, señor. Revise qué micrófono está usando.',
      }
      decir(causas[fallo] || `No pude escucharlo (${fallo || 'sin audio'}).`)
    }
    setEscuchando(true)
    r.start()
  }

  const citas = agenda.filter((e) => e.fecha === hoy()).sort((a, b) => a.hora.localeCompare(b.hora))

  return (
    <main className="jarvis">
      <div className="centro">
      <header>
        <img src={orbe} className={escuchando || ocupado ? 'orbe activo' : 'orbe'} width="170" height="170" alt="" />
        <h1>Jarvis</h1>
        <p>Su mayordomo personal</p>
        <select value={voz} onChange={(e) => setVoz(e.target.value)} aria-label="Voz">
          {voces.map((v) => <option key={v.name}>{v.name}</option>)}
        </select>
      </header>

      <section className="consola">
        <div className="chat" aria-live="polite">
          {mensajes.map((m, i) => (
            <div key={i} className={`burbuja ${m.de}`}>
              <p>{m.texto}</p>
              {m.enlace && <a href={m.enlace} target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>Abrir resultados</a>}
              {m.aviso !== undefined && <details><summary>Leer mensaje</summary>{m.aviso}</details>}
              {m.eventos?.length > 0 && (
                <>
                  <ul>{m.eventos.map((e, k) => <li key={k}>{e.fecha} {e.hora}: {e.titulo}</li>)}</ul>
                  <button type="button" onClick={() => agendar(i)}>Agendar</button>
                </>
              )}
              {m.doc && (
                <>
                  {m.doc.texto && <details><summary>Ver texto</summary><p style={{ whiteSpace: 'pre-wrap' }}>{m.doc.texto}</p></details>}
                  {m.doc.filas.length > 0 && <table>
                    <thead><tr>{m.doc.columnas.map((c, k) => <th key={k}>{c}</th>)}</tr></thead>
                    <tbody>{m.doc.filas.map((f, k) => <tr key={k}>{f.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody>
                  </table>}
                  {m.doc.filas.length > 0 && <button type="button" onClick={() => excel(m.doc)}>Descargar Excel</button>}
                  <button type="button" onClick={() => pdf(m.doc)}>Descargar PDF</button>
                </>
              )}
            </div>
          ))}
          <div ref={fin} />
        </div>

        <div className="ordenes">
          {ordenes.map((o) => <button key={o} type="button" onClick={() => enviar(o)}>{o}</button>)}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); enviar(texto) }}>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escriba su orden" aria-label="Su orden" />
          <button type="button" onClick={escuchar} disabled={escuchando || ocupado}>{escuchando ? 'Escuchando…' : 'Hablar'}</button>
          <button type="submit" className="enviar" disabled={ocupado}>{ocupado ? 'Pensando…' : 'Enviar'}</button>
        </form>
      </section>
      </div>

      <aside className="panel" aria-label="Panel">
        <section className="tablero">
          <div><strong>{tareas.filter((t) => !t.hecha).length}</strong>pendientes</div>
          <div><strong>{citas.length}</strong>citas hoy</div>
          <div><strong>{CARAS[animo]}</strong>{animo}</div>
        </section>

        <section className="tarjeta">
          <h2>Mi día</h2>
          {citas.length === 0 && <p className="vacio">Diga “agéndeme estudiar hoy a las 7 p. m.”</p>}
          <ol className="linea">
            {citas.map((e, i) => <li key={i}><time>{e.hora}</time>{e.titulo}</li>)}
          </ol>
        </section>

        <section className="tarjeta tareas">
          <h2>Tareas</h2>
          {tareas.length === 0 ? <p className="vacio">Diga “anota la tarea: repasar inglés”.</p> : (
            <>
              <progress max={tareas.length} value={tareas.filter((t) => t.hecha).length} aria-label="Avance" />
              {tareas.map((t, i) => (
                <label key={i} className={t.hecha ? 'hecha' : ''}>
                  <input type="checkbox" checked={t.hecha} onChange={() => setTareas((l) => l.map((x, j) => (j === i ? { ...x, hecha: !x.hecha } : x)))} />
                  {t.titulo}
                </label>
              ))}
              <button type="button" onClick={() => setTareas((l) => l.filter((t) => !t.hecha))}>Borrar hechas</button>
            </>
          )}
        </section>

        <section className="tarjeta">
          <h2>Pruebe con</h2>
          {EJEMPLOS.map(([nombre, orden]) => <button key={nombre} type="button" onClick={() => setTexto(orden)}>{nombre}</button>)}
        </section>
      </aside>
    </main>
  )
}