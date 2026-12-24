import 'server-only'
import { inflateRawSync } from 'zlib'

// Just enough of a spreadsheet reader for the Staff import: the cell text of
// every sheet in an .xlsx workbook (or a .csv file). No formulas, styles or
// formatting, and no third-party package to install on the server.

export type Sheet = { name: string; rows: string[][] }

function unzip(buf: Buffer): Map<string, Buffer> {
  // End of central directory: scan back from the end for its signature.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('not a zip file')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const files = new Map<string, Buffer>()
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip directory')
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8')
    p += 46 + nameLen + extraLen + commentLen
    if (!/^(xl\/|\[Content_Types\])/.test(name)) continue
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const data = buf.subarray(start, start + size)
    // A spreadsheet that inflates past 50 MB is not an applicant list.
    files.set(name, method === 8 ? inflateRawSync(data, { maxOutputLength: 50 * 1024 * 1024 }) : Buffer.from(data))
  }
  return files
}

const decode = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&')

const texts = (xml: string) => [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join('')

function colIndex(ref: string) {
  let n = 0
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64
  return n - 1
}

function readXlsx(buf: Buffer): Sheet[] {
  const files = unzip(buf)
  const get = (name: string) => files.get(name)?.toString('utf8') ?? ''
  const shared = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
  const rels = new Map([...get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => [
    /Id="([^"]+)"/.exec(m[0])?.[1] ?? '', /Target="([^"]+)"/.exec(m[0])?.[1] ?? '',
  ]))
  const sheets: Sheet[] = []
  for (const m of get('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const name = decode(/name="([^"]*)"/.exec(m[0])?.[1] ?? 'Sheet')
    let target = rels.get(/r:id="([^"]+)"/.exec(m[0])?.[1] ?? '') ?? ''
    target = target.replace(/^\//, '')
    if (!target.startsWith('xl/')) target = `xl/${target}`
    const rows: string[][] = []
    for (const r of get(target).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const row: string[] = []
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1]
        const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1]
        const type = /t="([^"]+)"/.exec(attrs)?.[1]
        const inner = c[2] ?? ''
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1]
        let val = type === 's' && v ? shared[Number(v)] ?? '' : type === 'inlineStr' ? texts(inner) : v !== undefined ? decode(v) : ''
        val = val.trim()
        row[ref ? colIndex(ref) : row.length] = val
      }
      rows.push(Array.from(row, (x) => x ?? ''))
    }
    sheets.push({ name, rows })
  }
  return sheets
}

function readCsv(text: string): Sheet[] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') q = false
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell.trim()); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell.trim()); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row) }
  return [{ name: 'Sheet1', rows }]
}

/** Reads an uploaded .xlsx or .csv into sheets of cell text. */
export function readSpreadsheet(buf: Buffer): Sheet[] {
  if (buf.subarray(0, 2).toString() === 'PK') return readXlsx(buf)
  return readCsv(buf.toString('utf8').replace(/^﻿/, ''))
}
