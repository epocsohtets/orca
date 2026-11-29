import React, { useId, useRef, useState } from 'react'
import { Paperclip } from 'lucide-react'
import { create } from 'zustand'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { HOME_META_CLASS } from '@/components/home/HomeCard'
import { MeetingPersonChip } from '@/components/meetings/MeetingPeoplePicker'
import type { MailDraft, MailRecipient } from '../../../../shared/mail/mail-types'
import { typedRecipients } from '../../../../shared/mail/mail-recipients'

const useMailDraft = create<{ draft: MailDraft | null; nonce: number }>(() => ({
  draft: null,
  nonce: 0
}))

/** Shows a message as it will go out; the person opens it in Outlook and presses Send there. */
export function openMailDraft(draft: MailDraft): void {
  useMailDraft.setState((state) => ({ draft, nonce: state.nonce + 1 }))
}

/** The one confirm before mail leaves the app: who it goes to, the subject, the body, the file. */
export function MailDraftSheetHost(): React.JSX.Element {
  const draft = useMailDraft((state) => state.draft)
  const nonce = useMailDraft((state) => state.nonce)
  return (
    <Sheet
      open={draft !== null}
      onOpenChange={(open) => !open && useMailDraft.setState({ draft: null })}
    >
      <SheetContent
        surface="opaque"
        className="w-[560px] max-w-[calc(100vw-32px)]"
        data-mail-draft=""
      >
        {/* The key starts each draft from its own recipients. */}
        {draft ? <MailDraftBody key={nonce} draft={draft} /> : null}
      </SheetContent>
    </Sheet>
  )
}

const ROW_CLASS = 'flex items-center gap-3 px-4 py-2'
const LABEL_CLASS = `w-16 shrink-0 ${HOME_META_CLASS}`

type Recipient = MailRecipient & { key: string }

/** Opens the draft in the mail app; null when it opened, else why not. */
async function openInMailApp(draft: MailDraft): Promise<string | null> {
  const opened = await window.api.mail.openDraft(draft).catch((error: unknown) => ({
    via: 'none' as const,
    message: error instanceof Error ? error.message : String(error)
  }))
  return opened.via === 'none' ? opened.message : null
}

function MailDraftBody({ draft }: { draft: MailDraft }): React.JSX.Element {
  const t = useTranslate()
  const toId = useId()
  const subjectId = useId()
  const toInput = useRef<HTMLInputElement>(null)
  const [to, setTo] = useState<Recipient[]>(() =>
    draft.to.map((recipient, index) => ({ ...recipient, key: `draft-${index}` }))
  )
  const [typed, setTyped] = useState('')
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const [opening, setOpening] = useState(false)
  const addTyped = (): void => {
    const at = Date.now()
    setTo([
      ...to,
      ...typedRecipients(typed).map((recipient, index) => ({
        ...recipient,
        key: `typed-${at}-${index}`
      }))
    ])
    setTyped('')
  }
  const open = async (): Promise<void> => {
    setOpening(true)
    // Text still in the address box counts, whether or not Enter or a blur made it a chip.
    const failed = await openInMailApp({
      ...draft,
      to: [...to.map(({ name, address }) => ({ name, address })), ...typedRecipients(typed)],
      subject,
      body
    })
    setOpening(false)
    if (failed === null) {
      useMailDraft.setState({ draft: null })
    } else {
      toast.error(t('mail.draft.failed', 'Could not open the mail'), { description: failed })
    }
  }
  return (
    <>
      <div className="flex min-h-14 items-center border-b border-border px-4 pr-12">
        <SheetTitle>{t('mail.draft.title', 'Mail')}</SheetTitle>
        <SheetDescription className="sr-only">{draft.subject}</SheetDescription>
      </div>
      <div className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto py-2">
        <div className={ROW_CLASS}>
          <label htmlFor={toId} className={LABEL_CLASS}>
            {t('mail.draft.to', 'To')}
          </label>
          {/* The box is the field, as in the meeting's people picker: chips, then a run to type an address. */}
          <div
            className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30"
            data-mail-draft-to=""
            onClick={() => toInput.current?.focus()}
          >
            {to.map((recipient) => (
              <span key={recipient.key} title={recipient.address ?? undefined}>
                <MeetingPersonChip
                  personId={recipient.address ?? recipient.name}
                  name={recipient.name}
                  onRemove={() => setTo(to.filter((entry) => entry.key !== recipient.key))}
                />
              </span>
            ))}
            <Input
              ref={toInput}
              id={toId}
              surface="embedded"
              autoComplete="off"
              className="h-6 min-w-24 flex-1"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              onBlur={addTyped}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) {
                  return
                }
                if (event.key === 'Enter' || event.key === ',' || event.key === ';') {
                  event.preventDefault()
                  addTyped()
                } else if (event.key === 'Backspace' && !typed && to.length > 0) {
                  setTo(to.slice(0, -1))
                }
              }}
            />
          </div>
        </div>
        <div className={ROW_CLASS}>
          <label htmlFor={subjectId} className={LABEL_CLASS}>
            {t('mail.draft.subject', 'Subject')}
          </label>
          <Input
            id={subjectId}
            value={subject}
            className="min-w-0 flex-1"
            onChange={(event) => setSubject(event.target.value)}
          />
        </div>
        <div className="px-4 py-2">
          <Textarea
            value={body}
            rows={8}
            aria-label={t('mail.draft.body', 'Body')}
            data-mail-draft-body=""
            onChange={(event) => setBody(event.target.value)}
          />
        </div>
        {draft.attachment ? (
          // The file that goes with the mail: a line, not a control.
          <p
            className="flex min-w-0 items-center gap-1.5 px-4 py-2 text-[13px] leading-5 text-foreground"
            data-mail-draft-attachment=""
          >
            <Paperclip aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{draft.attachment.name}</span>
          </p>
        ) : null}
      </div>
      <div className="flex justify-end border-t border-border p-4">
        <Button
          type="button"
          size="sm"
          disabled={opening}
          data-mail-draft-open=""
          onClick={() => void open()}
        >
          {t('mail.draft.open', 'Open in Outlook')}
        </Button>
      </div>
    </>
  )
}
