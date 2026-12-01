import { describe, expect, it } from 'vitest'
import { partialJsonStrings, writtenHeadings } from './partial-json-text'

describe('a JSON reply read while it is still being written', () => {
  it('gives the strings of an array as far as they have arrived, the last one half written', () => {
    const raw = '{"steps": ["단가를 \\"12월\\" 단가로 수정", "합계 다시 계'
    expect(partialJsonStrings(raw, 'steps')).toEqual(['단가를 "12월" 단가로 수정', '합계 다시 계'])
    expect(partialJsonStrings('{"ste', 'steps')).toEqual([])
  })

  it('reads one field of the objects in an array, and never a field name as a value', () => {
    const raw =
      '{"transcript": [{"speakerId": "m-1", "text": "시작하죠."}, {"speakerId": "m-2", "text": "네, 먼저'
    expect(partialJsonStrings(raw, 'transcript', 'text')).toEqual(['시작하죠.', '네, 먼저'])
  })

  it('lists a half-written document’s finished heading lines without its title', () => {
    const [document] = partialJsonStrings(
      '{"document": "# 제목\\n\\n## 고친 표\\n| a |\\n## 공유',
      'document'
    )
    expect(writtenHeadings(document)).toEqual(['고친 표'])
  })
})
