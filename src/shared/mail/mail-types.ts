/** A file dropped on the app, with its bytes: a mail dragged out of a mail app may have no path on disk. */
export type DroppedFile = { name: string; bytes: Uint8Array }

/** What a drop makes a new task from: the mail's subject (or the file's name) and who sent it. */
export type DroppedMailSummary = {
  title: string
  sender: string | null
  /** The day the mail says the work is due (YYYY-MM-DD), when it states one. */
  due?: string | null
}

/** One person a message goes to; a person whose address is unknown keeps the name only. */
export type MailRecipient = { name: string; address: string | null }

export type MailDraft = {
  to: MailRecipient[]
  subject: string
  body: string
  /** A file on disk, or text the app writes as the file. */
  attachment: { name: string; path: string } | { name: string; text: string } | null
}

/** Which way the draft opened: Outlook's new-message window, or a mailto: link with the file shown in Finder. */
export type MailDraftOpened = { via: 'outlook' | 'mailto' } | { via: 'none'; message: string }
