import type { MailRecipient } from './mail-types'

/** The people a run of typed text names: one per address or name, split on commas, semicolons or spaces between addresses. */
export function typedRecipients(text: string): MailRecipient[] {
  const entries = /@/.test(text) ? text.split(/[,;\s]+/) : text.split(/[,;]+/)
  return entries.flatMap((entry) => {
    const name = entry.trim()
    return name ? [{ name, address: name.includes('@') ? name : null }] : []
  })
}
