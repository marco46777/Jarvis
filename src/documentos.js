import ExcelJS from 'exceljs'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

const nombre = (t) => (t || 'documento').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 60)

export async function excel({ titulo, columnas, filas }) {
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet('Datos')
  hoja.addRow(columnas).font = { bold: true }
  filas.forEach((f) => hoja.addRow(f))
  // Totales con fórmulas de Excel, no calculados por la IA
  const suma = columnas.map((_, i) => i > 0 && filas.every((f) => typeof f[i] === 'number'))
  if (suma.some(Boolean)) {
    hoja.addRow(columnas.map((_, i) => {
      if (!suma[i]) return i === 0 ? 'Total' : ''
      const col = hoja.getColumn(i + 1).letter
      return { formula: `SUM(${col}2:${col}${filas.length + 1})`, result: filas.reduce((s, f) => s + f[i], 0) }
    })).font = { bold: true }
  }
  hoja.columns.forEach((c) => { c.width = 22 })
  const url = URL.createObjectURL(new Blob([await libro.xlsx.writeBuffer()]))
  const a = Object.assign(document.createElement('a'), { href: url, download: `${nombre(titulo)}.xlsx` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function pdf({ titulo, texto, columnas, filas }) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const M = 25
  let y = M

  // Escribe un bloque con su estilo y salta de página cuando hace falta
  function bloque(t, { fuente = 'times', estilo = 'normal', tam = 12, color = 30, sangria = 0, antes = 0, despues = 3, vineta = false } = {}) {
    doc.setFont(fuente, estilo).setFontSize(tam).setTextColor(color)
    const lineas = doc.splitTextToSize(t, ancho - 2 * M - sangria)
    const salto = tam * 0.5
    y += antes
    if (estilo === 'bold' && y > alto - M - 25) { doc.addPage(); y = M } // sin títulos al final de página
    lineas.forEach((linea, i) => {
      if (y > alto - M) { doc.addPage(); y = M }
      if (vineta && i === 0) doc.text('•', M + 2, y)
      doc.text(linea, M + sangria, y)
      y += salto
    })
    y += despues
  }

  bloque(titulo, { fuente: 'helvetica', estilo: 'bold', tam: 22, color: 20, despues: 2 })
  bloque(new Date().toLocaleDateString('es-CO', { dateStyle: 'long' }), { estilo: 'italic', tam: 10, color: 110 })
  doc.setDrawColor(79, 70, 229).setLineWidth(0.8).line(M, y - 3, ancho - M, y - 3)
  y += 6

  for (const cruda of (texto || '').split('\n')) {
    const linea = cruda.replace(/\*\*/g, '').trim()
    if (!linea) continue
    if (linea.startsWith('#')) bloque(linea.replace(/^#+\s*/, ''), { fuente: 'helvetica', estilo: 'bold', tam: 14, color: 40, antes: 4 })
    else if (/^[-*•] /.test(linea)) bloque(linea.slice(2), { sangria: 7, despues: 1, vineta: true })
    else bloque(linea, { despues: 4 })
  }

  if (filas.length) autoTable(doc, { head: [columnas], body: filas, startY: y, margin: { left: M, right: M }, headStyles: { fillColor: [79, 70, 229] } })

  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(130)
    doc.text(`${p} de ${paginas}`, ancho / 2, alto - 12, { align: 'center' })
  }
  doc.save(`${nombre(titulo)}.pdf`)
}
