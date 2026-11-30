/** Dependency-free binary writers for the S5 deliverables (CBZ / PDF). */

export interface ArchiveEntry {
  name: string
  bytes: Uint8Array
}

export interface PdfPage {
  jpeg: Uint8Array
  width: number
  height: number
}

const text = new TextEncoder()

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(size)
  let cursor = 0
  for (const part of parts) {
    out.set(part, cursor)
    cursor += part.length
  }
  return out
}

function u16(value: number): Uint8Array {
  return new Uint8Array([value & 255, (value >>> 8) & 255])
}

function u32(value: number): Uint8Array {
  return new Uint8Array([
    value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255,
  ])
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let value = i
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1)
    }
    table[i] = value >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** CBZ is a plain ZIP with stored (uncompressed) JPEG pages. */
export function makeZip(entries: ArchiveEntry[]): Blob {
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const entry of entries) {
    const name = text.encode(entry.name)
    const crc = crc32(entry.bytes)
    const size = entry.bytes.length
    locals.push(
      u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(crc), u32(size), u32(size), u16(name.length), u16(0), name, entry.bytes,
    )
    centrals.push(
      u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(crc), u32(size), u32(size), u16(name.length), u16(0), u16(0),
      u16(0), u16(0), u32(0), u32(offset), name,
    )
    offset += 30 + name.length + size
  }
  const central = concat(centrals)
  const end = concat([
    u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length),
    u32(central.length), u32(offset), u16(0),
  ])
  const archive = concat([...locals, central, end])
  return new Blob([archive.buffer as ArrayBuffer], { type: 'application/zip' })
}

/** Minimal PDF 1.4: one full-page DCTDecode (JPEG) image per page. */
export function makePdf(pages: PdfPage[]): Blob {
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let offset = 0
  const push = (part: Uint8Array | string) => {
    const bytes = typeof part === 'string' ? text.encode(part) : part
    chunks.push(bytes)
    offset += bytes.length
  }
  const writeObject = (id: number, parts: Array<Uint8Array | string>) => {
    offsets[id] = offset
    push(`${id} 0 obj\n`)
    for (const part of parts) push(part)
    push('\nendobj\n')
  }

  push('%PDF-1.4\n')
  writeObject(1, ['<< /Type /Catalog /Pages 2 0 R >>'])
  const total = 2 + pages.length * 3
  const kids = pages.map((_, index) => `${3 + index * 2} 0 R`).join(' ')
  writeObject(2, [`<< /Type /Pages /Kids [ ${kids} ] /Count ${pages.length} >>`])
  pages.forEach(({ jpeg, width, height }, index) => {
    const pageId = 3 + index * 2
    const contentId = pageId + 1
    const imageId = 3 + pages.length * 2 + index * 2
    writeObject(pageId, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] `
      + `/Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    ])
    const content = `q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q\n`
    writeObject(contentId, [
      `<< /Length ${text.encode(content).length} >>\nstream\n`, content, 'endstream',
    ])
    writeObject(imageId, [
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} `
      + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    ])
  })
  const xrefOffset = offset
  let xref = `xref\n0 ${total + 1}\n0000000000 65535 f \n`
  for (let id = 1; id <= total; id += 1) {
    xref += `${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`
  }
  push(xref)
  push(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)
  const pdf = concat(chunks)
  return new Blob([pdf.buffer as ArrayBuffer], { type: 'application/pdf' })
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
