import type { Translate } from '@/i18n/use-translate'
import { taskFolderName } from '@/components/work/inax-task-folder-move'
import type { HomeTask } from './home-board'
import type { HomeTaskLoop } from './home-task-loop'
import type { HomeLoopScript } from './home-task-loop-script'
import { agentFileLink } from './home-task-demo-scripts'

// shortcut: no agent runs behind a task on this build, so a task without a script of its own gets one made from
// its inAX body (Korean, as the bodies are): the open checklist items are the plan and the result's sections.
// Replace with a real agent session.

export type HomeTaskBrief = {
  background: string[]
  checklist: { text: string; done: boolean }[]
  doneWhen: string | null
  references: string[]
}

/**
 * A task body as inAX renders it back: the background as one paragraph, a checklist line per block, and
 * 「완료 기준: … 참고: …」 joined on one line. No part is required.
 */
export function readHomeTaskBody(body: string | undefined): HomeTaskBrief {
  const brief: HomeTaskBrief = { background: [], checklist: [], doneWhen: null, references: [] }
  for (const line of (body ?? '').split('\n')) {
    const item = /^\s*[-*]\s*\[([ xX])\]\s*(.+)$/.exec(line)
    if (item) {
      brief.checklist.push({ text: item[2].trim(), done: item[1] !== ' ' })
      continue
    }
    // 「완료 기준:」 and 「참고:」 each run to the next marker or the line's end.
    const parts = line.split(/(완료\s*기준|참고)\s*[:：]\s*/)
    brief.background.push(
      ...parts[0]
        .replace(/^\s*(?:#+|[-*])\s*/, '')
        .split(/(?<=[.!?])\s+/)
        .map((sentence) => sentence.trim())
        .filter(Boolean)
    )
    for (let index = 1; index < parts.length; index += 2) {
      const text = parts[index + 1]?.trim()
      if (!text) {
        continue
      }
      if (parts[index] === '참고') {
        brief.references.push(...text.split(/\s+\/\s+/))
      } else {
        brief.doneWhen = text
      }
    }
  }
  return brief
}

/** How an item of this kind is done, as the result's two lines under it; a second item of the kind gets the next pair. */
const KINDS: { match: RegExp; lines: [string, string][] }[] = [
  {
    match: /협의|의견|수렴|합의|논의|조율|승인|결재/g,
    lines: [
      [
        '안을 먼저 공유하고, 받은 의견을 사람별로 적습니다.',
        '의견이 갈리는 곳은 회의에서 정할 안건으로 올립니다.'
      ],
      [
        '의견을 받을 사람과 기한을 먼저 정합니다.',
        '받은 의견은 반영할 것과 보류할 것으로 나눠 적습니다.'
      ]
    ]
  },
  {
    match: /공유|전달|보고|안내|공지|발송|제출|배포|요청/g,
    lines: [
      ['받는 사람과 보내는 날짜를 정합니다.', '보낸 뒤에 받은 답을 이 문서에 적습니다.'],
      [
        '보낼 내용을 한 장으로 줄이고, 받는 사람마다 볼 부분을 표시합니다.',
        '보낸 날짜와 받은 사람을 이 문서에 적습니다.'
      ]
    ]
  },
  {
    match: /확인|검토|점검|검수|리뷰|비교/g,
    lines: [
      [
        '확인할 항목을 표로 정리하고, 하나씩 결과를 적습니다.',
        '맞지 않는 곳은 근거와 함께 표시합니다.'
      ],
      [
        '기준이 되는 문서를 먼저 정하고, 그 문서와 다른 곳을 찾습니다.',
        '고칠 곳과 그대로 둘 곳을 나눠 적습니다.'
      ]
    ]
  },
  {
    match: /취합|수집|모으|조사|캡처|목록|추리|뽑|집계/g,
    lines: [
      ['누구에게 받을지 먼저 적고, 받은 것을 한 표로 모읍니다.', '빠진 것은 다시 요청합니다.'],
      [
        '필요한 자료의 목록을 먼저 만들고, 가진 사람을 옆에 적습니다.',
        '모은 자료에는 날짜와 출처를 함께 적습니다.'
      ]
    ]
  },
  {
    match: /일정|예약|날짜|기한|확정/g,
    lines: [
      [
        '참석자가 되는 날짜를 모으고, 모두 되는 가장 이른 날짜로 잡습니다.',
        '잡은 날짜를 참석자에게 알립니다.'
      ],
      ['비어 있는 시간과 장소를 먼저 확인합니다.', '정한 날짜와 장소를 한 번에 알립니다.']
    ]
  },
  {
    match: /작성|초안|쓰기|만들|제작|설계|정리/g,
    lines: [
      ['초안을 쓰고, 정하지 못한 곳은 표시해 둡니다.', '초안이 나오면 검토를 요청합니다.'],
      ['목차를 먼저 잡고, 항목마다 한 줄씩 채웁니다.', '숫자와 이름에는 출처를 옆에 적습니다.']
    ]
  }
]
/** The kind an item's last such word names: 「검토 초안 작성」 is written, 「검토 요청」 is sent. */
function kindOf(name: string): (typeof KINDS)[number] | undefined {
  const last = (kind: (typeof KINDS)[number]): number =>
    Math.max(-1, ...[...name.matchAll(kind.match)].map((found) => found.index))
  return KINDS.filter((kind) => last(kind) >= 0).sort((a, b) => last(b) - last(a))[0]
}

/** 「새 목차안 작성 (대분류 6개 이내)」 is called 「새 목차안 작성」; what is in the brackets is its condition. */
function itemParts(text: string): { name: string; condition: string | null } {
  const found = /^(.*\S)\s*\(([^)]+)\)\s*$/.exec(text)
  return found ? { name: found[1], condition: found[2] } : { name: text, condition: null }
}

/** With no checklist: three items from the title, 「거래처 견적 비교」 as 거래처 견적 + 비교. */
function titleItems(title: string): string[] {
  const found =
    /^(.*\S)\s+(정리|작성|검토|취합|조율|비교|확인|제출|공유|준비|발급|수정|개선|공지)$/.exec(title)
  const subject = found?.[1] ?? title
  const draft = !found || found[2] === '작성' ? '초안' : `${found[2]} 초안`
  return [`${subject} 자료 취합`, `${subject} ${draft} 작성`, `${subject} 검토 요청`]
}

/** What is left to do, the item I chose first. */
function openItems(title: string, brief: HomeTaskBrief, choiceId?: string | null): string[] {
  const open = brief.checklist.filter((item) => !item.done).map((item) => item.text)
  const items = open.length > 0 ? open : brief.checklist.length > 0 ? [] : titleItems(title)
  return choiceId === 'b' && items.length > 1 ? [items[1], items[0], ...items.slice(2)] : items
}

/** The result file's name: the task's own title. */
export function homeTaskBodyFile(title: string): string {
  return `${taskFolderName(title)}.md`
}

/** The result: the task's background, what is left in the order I chose, how each is done, and when it is done. */
export function homeTaskBodyMarkdown(
  task: Pick<HomeTask, 'title' | 'body'>,
  choiceId?: string | null
): string {
  const brief = readHomeTaskBody(task.body)
  const items = openItems(task.title, brief, choiceId)
  const done = brief.checklist.filter((item) => item.done)
  const seen = new Map<unknown, number>()
  return [
    `# ${task.title} 진행안`,
    '',
    ...(brief.background.length > 0 ? [...brief.background, ''] : []),
    '## 진행 순서',
    '',
    ...items.map((item, index) => `${index + 1}. ${item}`),
    '',
    // What each item takes is still to do: a line to tick, under the item's own name.
    ...items.flatMap((item, index) => {
      const { name, condition } = itemParts(item)
      const kind = kindOf(name)
      const nth = seen.get(kind) ?? 0
      seen.set(kind, nth + 1)
      const lines = [
        ...(condition ? [`지킬 것: ${condition}`] : []),
        ...(kind?.lines[nth % kind.lines.length] ?? [])
      ]
      return lines.length > 0
        ? [`## ${index + 1}. ${name}`, '', ...lines.map((line) => `- [ ] ${line}`), '']
        : []
    }),
    ...(done.length > 0
      ? ['## 끝난 항목', '', ...done.map((item) => `- [x] ${item.text}`), '']
      : []),
    ...(brief.doneWhen ? ['## 완료 기준', '', `- [ ] ${brief.doneWhen}`, ''] : []),
    ...(brief.references.length > 0
      ? ['## 참고 자료', '', ...brief.references.map((reference) => `- ${reference}`), '']
      : [])
  ].join('\n')
}

/** The script of a task with none of its own, as far as my answer has shaped it. */
export function homeTaskBodyScript(
  t: Translate,
  task: Pick<HomeTask, 'title' | 'body'>,
  loop?: HomeTaskLoop
): HomeLoopScript {
  const brief = readHomeTaskBody(task.body)
  const asked = openItems(task.title, brief)
  const items = openItems(task.title, brief, loop?.answer?.choiceId)
  const fileName = homeTaskBodyFile(task.title)
  const file = loop?.work && 'file' in loop.work ? loop.work.file : null
  const steps = [...asked.slice(0, 5), `「${fileName}」로 정리해 업무 폴더에 저장`]
  // Two things left: which comes first is mine to say. Otherwise the one question is who reads the result.
  const ordered = asked.length > 1
  const forTeam = !ordered && loop?.answer?.choiceId === 'b'
  return {
    plan: `이렇게 진행하겠습니다.\n\n${steps.map((step, index) => `${index + 1}. ${step}`).join('\n')}`,
    question: ordered
      ? '어느 항목부터 할까요?'
      : t('taskLoop.script.question', 'Who should the draft be written for?'),
    choices: ordered
      ? [
          { id: 'a', label: itemParts(asked[0]).name, recommended: true },
          { id: 'b', label: itemParts(asked[1]).name }
        ]
      : [
          { id: 'a', label: t('taskLoop.script.choiceA', 'For me'), recommended: true },
          { id: 'b', label: t('taskLoop.script.choiceB', 'For the project team') }
        ],
    draft: [
      `**${task.title} 진행안**`,
      ...(file ? [`${agentFileLink(fileName, file)}를 업무 폴더에 저장했습니다.`] : []),
      ...(forTeam
        ? [t('taskLoop.script.readerTeam', 'Written for the project team to read.')]
        : []),
      items.map((item, index) => `${index + 1}. ${item}`).join('\n')
    ].join('\n\n'),
    next: '',
    output: t('taskLoop.script.output', '{{title}} (draft)', { title: task.title }),
    note: t('taskLoop.script.note', 'Wrote the draft of “{{title}}”. Please review it.', {
      title: task.title
    })
  }
}
