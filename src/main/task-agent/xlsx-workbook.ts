import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

// shortcut: reads and writes plain cell values only (no formulas, dates as Excel serials, one style per cell);
// take a full workbook library when a task needs formatting or formulas back.

export type Cell = string | number | null
export type Sheet = { name: string; rows: Cell[][] }
/** How a written cell looks: a header in bold, an amount with thousands separators. */
export type CellStyle = 'plain' | 'amount' | 'bold'

const XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}

function unescapeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name: string) =>
    name.startsWith('#x') || name.startsWith('#X')
      ? String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      : name.startsWith('#')
        ? String.fromCodePoint(Number.parseInt(name.slice(1), 10))
        : (XML_ENTITIES[name] ?? whole)
  )
}

function escapeXml(text: string): string {
  return text.replace(
    /[&<>"]/g,
    (char) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[char]};`
  )
}

/** The text of every <t> run inside one element (a shared string or an inline string). */
function runsText(xml: string): string {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1])).join('')
}

function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? 'A'
  return [...letters].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1
}

function columnName(index: number): string {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  }
  return name
}

/** Every sheet of an .xlsx file, in workbook order, as rows of plain values. */
export function readWorkbook(bytes: Uint8Array): Sheet[] {
  const files = unzipSync(bytes)
  const text = (path: string): string => (files[path] ? strFromU8(files[path]) : '')
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    runsText(m[1])
  )
  const targets = new Map(
    [...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => [
      /Id="([^"]+)"/.exec(m[0])?.[1] ?? '',
      /Target="([^"]+)"/.exec(m[0])?.[1] ?? ''
    ])
  )
  return [...text('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map((m) => {
    const name = unescapeXml(/name="([^"]*)"/.exec(m[0])?.[1] ?? '')
    const target = targets.get(/r:id="([^"]+)"/.exec(m[0])?.[1] ?? '') ?? ''
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`
    const rows: Cell[][] = []
    for (const row of text(path).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const at = Number(/\br="(\d+)"/.exec(row[1])?.[1] ?? rows.length + 1) - 1
      const cells: Cell[] = []
      for (const cell of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /\br="([A-Z]+\d+)"/i.exec(cell[1])?.[1]
        const type = /\bt="(\w+)"/.exec(cell[1])?.[1]
        const body = cell[2] ?? ''
        const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
        const value: Cell =
          type === 's'
            ? (shared[Number(raw)] ?? '')
            : type === 'inlineStr'
              ? runsText(body)
              : type === 'str' || type === 'e'
                ? unescapeXml(raw ?? '')
                : type === 'b'
                  ? raw === '1'
                    ? 'TRUE'
                    : 'FALSE'
                  : raw === undefined || raw === ''
                    ? null
                    : Number(raw)
        cells[ref ? columnIndex(ref) : cells.length] = value
      }
      rows[at] = Array.from(cells, (value) => value ?? null)
    }
    return { name, rows: Array.from(rows, (row) => row ?? []) }
  })
}

const STYLE_INDEX: Record<CellStyle, number> = { plain: 0, amount: 1, bold: 2 }

function sheetXml(
  sheet: Sheet,
  styleOf: (row: number, col: number, value: Cell) => CellStyle
): string {
  const width = Math.max(1, ...sheet.rows.map((row) => row.length))
  // A column as wide as its longest value, counting a Hangul syllable as two.
  const cols = Array.from({ length: width }, (_, col) => {
    const longest = Math.max(
      8,
      ...sheet.rows.map((row) => {
        const value = row[col]
        const shown = typeof value === 'number' ? value.toLocaleString('en-US') : (value ?? '')
        return [...shown].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x1100 ? 2 : 1), 0)
      })
    )
    return `<col min="${col + 1}" max="${col + 1}" width="${Math.min(60, longest + 2)}" customWidth="1"/>`
  }).join('')
  const rows = sheet.rows
    .map((row, r) => {
      const cells = row
        .map((value, c) => {
          if (value === null || value === '') {
            return ''
          }
          const ref = `${columnName(c)}${r + 1}`
          const s = STYLE_INDEX[styleOf(r, c, value)]
          return typeof value === 'number'
            ? `<c r="${ref}" s="${s}"><v>${value}</v></c>`
            : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
        })
        .join('')
      return `<row r="${r + 1}">${cells}</row>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`
}

/** An .xlsx file of plain values; `styleOf` picks each cell's look. */
export function writeWorkbook(
  sheets: Sheet[],
  styleOf: (sheet: number, row: number, col: number, value: Cell) => CellStyle = () => 'plain'
): Uint8Array {
  const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('')}</Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${ns}"><sheets>${sheets
      .map(
        (sheet, i) =>
          `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
      )
      .join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="${ns}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join(
        ''
      )}<Relationship Id="rId${sheets.length + 1}" Type="${ns}/styles" Target="styles.xml"/></Relationships>`),
    // Style 0 plain, 1 #,##0 (built-in format 3), 2 bold.
    'xl/styles.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  }
  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(
      sheetXml(sheet, (row, col, value) => styleOf(i, row, col, value))
    )
  })
  return zipSync(files)
}
