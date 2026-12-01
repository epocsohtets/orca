import type { SettlementSummary } from '../../shared/task-agent/task-agent-types'
import type { TaskCommentBrief } from '../../shared/task-agent/work-text-types'
import { commentsBlock } from './task-agent-text'
import { materialsBlock, type WorkTextMaterial } from './work-text-materials'
import { gluedParticle, isText, unknownFileName, type Checked } from './work-text-json'

const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`

/** The settlement's numbers as the code computed them: the only figures its explanation may hold. */
export function settlementFacts(summary: SettlementSummary): string {
  return [
    `읽은 파일: ${summary.sourceName}`,
    `정리 파일: ${summary.resultName}`,
    `읽은 줄: ${summary.rowCount}줄${summary.counted ? ` (분류마다 한 줄로 합친 표, 모두 ${summary.categories.reduce((sum, entry) => sum + entry.count, 0)}건)` : ''}`,
    `합계: ${won(summary.total)}`,
    '분류별 합계:',
    ...summary.categories.map((entry) => `- ${entry.name}: ${entry.count}건, ${won(entry.sum)}`),
    ...(summary.check
      ? [
          `같은 폴더의 요약 파일 ${summary.check.sourceName}: ${summary.check.count}건, ${won(summary.check.total)}`
        ]
      : []),
    ...(summary.counted
      ? ['이상값: 분류마다 한 줄로 합친 표라서 찾지 않았음']
      : [`이상값 기준: ${summary.ruleText}`, `이상값: ${summary.outliers.length}줄`]),
    ...summary.outliers.map(
      (row) =>
        `- ${row.line}번째 줄, ${row.date || '날짜 없음'}, ${row.category}, 「${row.memo}」, ${won(row.amount)}: ${row.reason}`
    )
  ].join('\n')
}

export function settlementNotePrompt(
  title: string,
  summary: SettlementSummary,
  /** The mails kept in the task's folder: what was asked, and by when. */
  mails: readonly WorkTextMaterial[] = [],
  comments: readonly TaskCommentBrief[] = [],
  /** The workbooks the numbers were computed from, to read a comment against (which rows it speaks of). */
  sources: readonly WorkTextMaterial[] = []
): string {
  return [
    `<업무 제목>${title}</업무 제목>`,
    ...(mails.length > 0 ? [materialsBlock('요청_메일', mails)] : []),
    ...commentsBlock(comments),
    ...(comments.length > 0 && sources.length > 0 ? [materialsBlock('원본_파일', sources)] : []),
    '<계산_결과>',
    settlementFacts(summary),
    '</계산_결과>',
    '',
    '위 계산은 앱이 엑셀 파일에서 직접 했습니다. 이 결과를 담당자에게 대화로 알리는 글을 씁니다.',
    '',
    '{"text": "…"}',
    '',
    '- 숫자는 위 계산 결과에 있는 것만 씁니다. 더하거나 빼거나 나누어 새 숫자를 만들지 않습니다. 비율, 평균, 차이를 계산하지 않습니다.',
    '- 금액은 계산 결과에 적힌 모양 그대로(예: 1,250,000원) 씁니다. 「125만 원」처럼 바꿔 쓰지 않습니다.',
    '- 번호 목록을 쓰지 않습니다. 나열은 `- ` 로 합니다.',
    `- 합계, 분류별 합계, 이상값(있으면 줄마다 왜 이상값인지)을 담습니다. 이상값이 없거나 찾지 않았으면 그렇게 씁니다.${summary.check ? ` 요약 파일 ${summary.check.sourceName} 과 건수와 합계가 같은지 다른지 씁니다.` : ''}`,
    ...(mails.length > 0
      ? [
          '- 요청 메일에 기한이나 따로 요청한 것이 있으면 마지막에 한 줄로 적습니다: 메일에 적힌 날짜와 시각 그대로, 무엇을 언제까지 누구에게.'
        ]
      : []),
    ...(comments.length > 0
      ? [
          '- 댓글이 말한 것(건수, 금액, 빠진 영수증 등)을 계산 결과와 맞춰 봅니다. 원본 파일의 줄을 직접 세어 봅니다(예: 댓글은 영수증 없는 건이 3건이라 하고 파일에 그렇게 표시된 줄은 2줄). 서로 다르면 마지막에 「확인이 필요한 것」으로 한 줄씩 적습니다: 댓글은 무엇이라 했고 파일은 무엇인지, 누구에게 확인할지. 같으면 따로 적지 않습니다. 댓글의 숫자는 댓글에 적힌 그대로만 씁니다.'
        ]
      : []),
    '- 계산 결과에 이름이 없는 파일은 말하지 않습니다. 없는 파일을 「받지 못했다」, 「대조하지 못했다」고도 쓰지 않습니다.',
    `- 두 파일 이름 ${summary.sourceName} 과 ${summary.resultName} 을 각각 한 번씩 그대로 넣습니다.`,
    '- markdown, 12줄 이내입니다. 제목 줄은 쓰지 않습니다.'
  ].join('\n')
}

/** Every run of digits in a text, without its thousands separators. */
export function numbersIn(text: string): string[] {
  // 「03」 and 「3」 are one number: a date's day is written both ways.
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((found) =>
    String(Number(found[0].replace(/,/g, '')))
  )
}

/** A sentence right under a list would be read as part of its last item: a blank line sets it apart. */
export function apartFromLists(markdown: string): string {
  return markdown
    .replace(/^(- .*)\n(?=[^-\n])/gm, '$1\n\n')
    .replace(/^([^-\n].*)\n(?=- )/gm, '$1\n\n')
}

export function checkSettlementNote(
  summary: SettlementSummary,
  mails: readonly WorkTextMaterial[] = [],
  comments: readonly TaskCommentBrief[] = [],
  sources: readonly WorkTextMaterial[] = []
): (json: unknown) => Checked<{ text: string }> {
  // A mail's own date and hour may be said back; every other number is the code's.
  const given = [
    settlementFacts(summary),
    ...mails.map((mail) => mail.text ?? ''),
    ...comments.map((comment) => `${comment.on} ${comment.text}`),
    // Read against a comment, the file's own cells may be said back; so may a count of its rows.
    ...(comments.length > 0 ? sources.map((source) => source.text ?? '') : [])
  ].join('\n')
  const allowed = new Set(numbersIn(given))
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const text = (json as { text?: unknown }).text
    if (!isText(text)) {
      return { problem: 'text 가 있어야 합니다' }
    }
    const rowCount = comments.length > 0 ? summary.rowCount : 0
    const invented = numbersIn(text).find(
      (number) => !allowed.has(number) && !(/^\d+$/.test(number) && Number(number) <= rowCount)
    )
    if (invented !== undefined) {
      return {
        problem: `숫자 ${invented} 은 계산 결과에 없습니다. 계산 결과에 있는 숫자만 그 모양 그대로 씁니다`
      }
    }
    const stranger = unknownFileName(text, given)
    if (stranger) {
      return { problem: `${stranger} 은 계산 결과에 없는 파일입니다. 없는 파일은 말하지 않습니다` }
    }
    for (const name of [summary.sourceName, summary.resultName]) {
      if (text.split(name).length !== 2) {
        return { problem: `파일 이름 ${name} 이 정확히 한 번 있어야 합니다` }
      }
    }
    const glued = gluedParticle(text)
    return glued
      ? { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다` }
      : { value: { text: apartFromLists(text.trim()) } }
  }
}
