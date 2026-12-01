/** The text of a JSON string literal that starts at `from` (after its opening quote), as far as it has arrived. */
function readString(raw: string, from: number): { text: string; end: number; closed: boolean } {
  let text = ''
  for (let index = from; index < raw.length; index += 1) {
    const char = raw[index]
    if (char === '"') {
      return { text, end: index + 1, closed: true }
    }
    if (char !== '\\') {
      text += char
      continue
    }
    const next = raw[index + 1]
    if (next === undefined) {
      break
    }
    if (next === 'u') {
      const code = raw.slice(index + 2, index + 6)
      if (code.length < 4) {
        break
      }
      text += String.fromCharCode(Number.parseInt(code, 16))
      index += 5
      continue
    }
    text += { n: '\n', t: '\t', r: '', b: '', f: '' }[next] ?? next
    index += 1
  }
  return { text, end: raw.length, closed: false }
}

/**
 * The strings under `"key"` in a JSON reply that is still being written: the one string, or every string inside
 * the array or the objects there (their `field`, when given). The last one may be half written.
 */
export function partialJsonStrings(raw: string, key: string, field?: string): string[] {
  const found = new RegExp(`"${key}"\\s*:\\s*`).exec(raw)
  if (!found) {
    return []
  }
  let index = found.index + found[0].length
  if (raw[index] === '"') {
    return [readString(raw, index + 1).text]
  }
  if (raw[index] !== '[') {
    return []
  }
  const strings: string[] = []
  let depth = 0
  let name: string | null = null
  for (index += 1; index < raw.length; index += 1) {
    const char = raw[index]
    if (char === '"') {
      const read = readString(raw, index + 1)
      const isName = /^\s*:/.test(raw.slice(read.end, read.end + 8)) && read.closed
      if (isName) {
        name = read.text
      } else if (!field || (depth === 1 && name === field)) {
        strings.push(read.text)
      }
      index = read.end - 1
    } else if (char === '{' || char === '[') {
      depth += 1
    } else if (char === '}') {
      depth -= 1
    } else if (char === ']') {
      if (depth === 0) {
        break
      }
      depth -= 1
    }
  }
  return strings
}

/** The headings below the title that a markdown document has so far, whole lines only. */
export function writtenHeadings(markdown: string): string[] {
  return markdown
    .split('\n')
    .slice(0, -1)
    .flatMap((line) => {
      const heading = /^#{2,3}\s+(.+?)\s*$/.exec(line)
      return heading ? [heading[1]] : []
    })
}
