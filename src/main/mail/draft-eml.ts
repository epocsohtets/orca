import { randomUUID } from 'node:crypto'
import type { MailRecipient } from '../../shared/mail/mail-types'

/** RFC 2047 words, each under 76 characters; split on characters so no word cuts a UTF-8 sequence. */
function encodeWords(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) {
    return text
  }
  const words: string[] = []
  let chunk = ''
  for (const char of text) {
    // 45 bytes of UTF-8 is 60 base64 characters, 72 with the =?UTF-8?B?…?= around it.
    if (Buffer.byteLength(chunk + char) > 45) {
      words.push(chunk)
      chunk = ''
    }
    chunk += char
  }
  words.push(chunk)
  return words.map((word) => `=?UTF-8?B?${Buffer.from(word).toString('base64')}?=`).join('\r\n ')
}

function base64Lines(bytes: Uint8Array | string): string {
  return (
    Buffer.from(bytes)
      .toString('base64')
      .match(/.{1,76}/g) ?? []
  ).join('\r\n')
}

function address(recipient: MailRecipient): string {
  const name = recipient.name.replace(/["\\\r\n]/g, '').trim()
  if (!recipient.address) {
    return encodeWords(name)
  }
  // A typed address comes as its own name: only a person's name is a display name.
  if (!name || name === recipient.address) {
    return recipient.address
  }
  return `${/^[\x20-\x7e]*$/.test(name) ? `"${name}"` : encodeWords(name)} <${recipient.address}>`
}

/**
 * A message for the mail app to open as a new draft (X-Unsent: 1), never sent from here. One plain-text body
 * and at most one attachment.
 */
export function buildDraftEml(draft: {
  to: readonly MailRecipient[]
  subject: string
  body: string
  attachment: { name: string; bytes: Uint8Array } | null
}): string {
  const boundary = `orca-${randomUUID()}`
  const headers = [
    'X-Unsent: 1',
    ...(draft.to.length > 0 ? [`To: ${draft.to.map(address).join(',\r\n ')}`] : []),
    `Subject: ${encodeWords(draft.subject.replace(/[\r\n]+/g, ' '))}`,
    'MIME-Version: 1.0'
  ]
  const text = [
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(draft.body.replace(/\r?\n/g, '\r\n'))
  ]
  if (!draft.attachment) {
    return [...headers, ...text, ''].join('\r\n')
  }
  const fileName = draft.attachment.name.replace(/["\\\r\n]/g, '')
  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    ...text,
    `--${boundary}`,
    `Content-Type: application/octet-stream; name="${encodeWords(fileName)}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${encodeWords(fileName)}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    '',
    base64Lines(draft.attachment.bytes),
    `--${boundary}--`,
    ''
  ].join('\r\n')
}

/** The same message as a mailto: link, which carries no attachment. */
export function buildMailtoUrl(draft: {
  to: readonly MailRecipient[]
  subject: string
  body: string
}): string {
  const to = draft.to.flatMap((recipient) => (recipient.address ? [recipient.address] : []))
  const query = `subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`
  return `mailto:${to.map(encodeURIComponent).join(',')}?${query}`
}
