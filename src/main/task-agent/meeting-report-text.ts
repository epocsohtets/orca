import { withKoreanDates } from './work-text-figures'
import { emptySection, gluedParticle, isText, type Checked } from './work-text-json'

export function meetingReportPrompt(
  title: string,
  minutesMarkdown: string,
  taskFiles: readonly { task: string; files: string[] }[] = []
): string {
  return [
    '<회의록>',
    minutesMarkdown,
    '</회의록>',
    ...(taskFiles.length > 0
      ? [
          '<업무_폴더의_파일>',
          '회의가 다룬 업무의 폴더에 지금 있는 파일입니다(확인용: 보고서에 옮겨 적지 않습니다). 어떤 것이 「아직 정해지지 않았다」, 「자료가 없다」고 쓰기 전에 여기를 봅니다: 그 내용의 파일이 있으면 정해지지 않았다고 쓰지 않고, 그 파일에 있다고 씁니다.',
          ...taskFiles.map(
            (entry) => `- ${entry.task}: ${entry.files.join(', ') || '(파일 없음)'}`
          ),
          '</업무_폴더의_파일>'
        ]
      : []),
    '',
    `회의 「${title}」에 오지 않은 윗사람에게 올릴 결과 보고서의 초안을 씁니다. 회의록에 있는 것만 씁니다.`,
    '',
    '{"document": "…"}',
    '',
    '- 표에 빈 칸을 두지 않습니다. 까닭이 없는 줄이 하나라도 있으면 「까닭」 칸을 표에서 빼고, 까닭이 있는 것만 문장으로 씁니다.',
    '- 업무 폴더의 파일 이름을 늘어놓지 않습니다. 파일 목록은 사실을 확인하는 데만 쓰고, 보고서에는 적지 않습니다.',
    '- 까닭은 회의록에 까닭이 있을 때만 씁니다. 「회의에서 그렇게 정했습니다」는 까닭이 아닙니다: 까닭이 없으면 그 칸이나 문장을 두지 않습니다.',
    '- 회의록을 그대로 옮기지 않습니다. 보고받는 사람이 먼저 알아야 할 것부터 씁니다: 결론, 정한 것과 그 까닭, 누가 무엇을 언제까지 하는지, 보고받는 사람이 정해 주어야 할 것(있을 때만).',
    '- 사람 이름과 수치는 회의록에 적힌 그대로 씁니다. 날짜는 글과 표 어디서나 「12월 3일」처럼 씁니다. 업무의 상태는 회의록의 낱말(백로그, 할 일, 진행 중, 완료, 보류) 그대로 씁니다.',
    '- 확인할 것을 적을 때는 누가 무엇을 확인하는지를 말하는 온전한 문장으로 쓰거나, 「확인할 것 | 확인하는 사람」 두 칸의 표로 씁니다.',
    '- 내용이 없는 절을 만들지 않습니다.',
    `- markdown 으로 쓰고 첫 줄은 「# ${title} 결과 보고 (초안)」입니다.`
  ].join('\n')
}

export function checkMeetingReport(json: unknown): Checked<{ document: string }> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
  const document = (json as { document?: unknown }).document
  if (!isText(document) || !document.trim().startsWith('# ') || document.length < 150) {
    return { problem: 'document 는 「# 제목」으로 시작하는 실제 내용이어야 합니다' }
  }
  const empty = emptySection(document)
  if (empty) {
    return { problem: `「${empty}」 절에 내용이 없습니다` }
  }
  // 「| 정한 것 |  |」: a table cell left empty.
  const blank = /^\|.*\|[ \t]*\|/m.exec(document.replace(/^\|[\s|:-]+\|$/gm, ''))?.[0]
  if (blank) {
    return {
      problem: `표의 줄 「${blank.trim()}」에 빈 칸이 있습니다. 칸을 채우거나, 그 칸이 빈 줄이 있으면 그 열을 뺍니다`,
      quote: blank.trim(),
      rescued: { document: `${withKoreanDates(document.trim())}\n` }
    }
  }
  const glued = gluedParticle(document)
  // A report is read by a person, tables too: every date is written 12월 3일, here rather than asked for again.
  return glued
    ? { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다`, quote: glued }
    : { value: { document: `${withKoreanDates(document.trim())}\n` } }
}
