import { describe, expect, it } from 'vitest'
import PostalMime from 'postal-mime'
import { typedRecipients } from '../../shared/mail/mail-recipients'
import { buildDraftEml, buildMailtoUrl } from './draft-eml'

const subject = '11월 협의체 회의록 — 결정 사항과 후속 업무, 담당자별 기한 정리본'
const xlsx = new Uint8Array(Array.from({ length: 300 }, (_, i) => (i * 37) % 256))

describe('buildDraftEml', () => {
  it('writes a draft Outlook opens unsent, and every field reads back unchanged', async () => {
    const eml = buildDraftEml({
      to: [
        { name: '김병석', address: 'bs.kim@example.com' },
        { name: 'Jane Doe', address: 'jane@example.com' },
        { name: '정원태', address: null }
      ],
      subject,
      body: '첫 줄입니다.\n둘째 줄입니다.',
      attachment: { name: '11월 정산 자료.xlsx', bytes: xlsx }
    })

    const headers = eml.slice(0, eml.indexOf('\r\n\r\n'))
    expect(headers.split('\r\n')[0]).toBe('X-Unsent: 1')
    // Header lines are 7-bit and short: the Korean subject goes as RFC 2047 words.
    expect(headers).toMatch(/^Subject: =\?UTF-8\?B\?/m)
    for (const line of eml.split('\r\n')) {
      expect(line.length).toBeLessThanOrEqual(998)
      expect(line).toMatch(/^[\x20-\x7e]*$/)
    }

    const parsed = await PostalMime.parse(eml)
    expect(parsed.subject).toBe(subject)
    expect(parsed.to).toEqual([
      { name: '김병석', address: 'bs.kim@example.com' },
      { name: 'Jane Doe', address: 'jane@example.com' },
      { name: '정원태', address: '' }
    ])
    expect(parsed.text?.trim()).toBe('첫 줄입니다.\n둘째 줄입니다.')
    expect(parsed.attachments).toHaveLength(1)
    expect(parsed.attachments[0].filename).toBe('11월 정산 자료.xlsx')
    expect(parsed.attachments[0].disposition).toBe('attachment')
    const content = parsed.attachments[0].content
    expect(typeof content === 'string' ? content : new Uint8Array(content)).toEqual(xlsx)
  })

  it('without an attachment is a single text part', async () => {
    const eml = buildDraftEml({ to: [], subject: 'Plain', body: '본문', attachment: null })
    expect(eml).not.toContain('multipart')
    const parsed = await PostalMime.parse(eml)
    expect(parsed.subject).toBe('Plain')
    expect(parsed.text?.trim()).toBe('본문')
    expect(parsed.attachments).toEqual([])
  })

  it('addresses text left typed in the address box, beside the chips', async () => {
    const eml = buildDraftEml({
      to: [
        { name: '김병석', address: 'bs.kim@example.com' },
        ...typedRecipients(' jane@example.com, wt.jung@example.com ')
      ],
      subject: 'Plain',
      body: '본문',
      attachment: null
    })
    expect(eml).toContain('\r\n jane@example.com,\r\n wt.jung@example.com\r\n')
    const parsed = await PostalMime.parse(eml)
    expect(parsed.to?.map((entry) => entry.address)).toEqual([
      'bs.kim@example.com',
      'jane@example.com',
      'wt.jung@example.com'
    ])
    expect(typedRecipients('  ')).toEqual([])
  })
})

describe('buildMailtoUrl', () => {
  it('carries only the known addresses, and the subject and body encoded', () => {
    const url = buildMailtoUrl({
      to: [
        { name: '김병석', address: 'bs.kim@example.com' },
        { name: '정원태', address: null }
      ],
      subject: '회의록 & 결정',
      body: '한 줄\n두 줄'
    })
    expect(url).toBe(
      `mailto:bs.kim%40example.com?subject=${encodeURIComponent('회의록 & 결정')}&body=${encodeURIComponent('한 줄\n두 줄')}`
    )
  })
})
