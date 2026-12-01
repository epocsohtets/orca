import { getIntlLocaleForCopy } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import type { HomeChoice, HomeTask } from './home-board'
import {
  homeLoopDraftAt,
  homeLoopFollowUps,
  homeLoopHandedByLine,
  homeLoopQuestionAt,
  homeLoopReached,
  homeLoopStepAt,
  type HomeLoopWork,
  type HomeTaskLoop,
  type InaxStatus
} from './home-task-loop'
import { homeTaskResultFile } from './home-task-demo-scripts'

// A task's agent speaks the model's words, kept on its loop as each step is written (home-task-demo-work).
// shortcut: the sample tasks of the signed-out demo keep a script written for them; no model runs for those.

export type HomeLoopScript = {
  plan: string
  question: string
  choices: HomeChoice[]
  /**
   * The output for the answer I gave, as markdown. Null for a task with nothing prepared: the agent then says
   * what it does next (`next`) and proposes nothing, because it has nothing to show.
   */
  draft: string | null
  /** What the agent says after my answer when there is no draft. */
  next: string
  /** What the draft is called, on the task. */
  output: string
  /** The progress note the agent writes ahead for the day-end card. */
  note: string
  /**
   * The agent's next step for a line I wrote after its result, as markdown. Absent: the agent has no step for it
   * and works on the line for a moment, then goes back to its result (never a canned acknowledgement).
   */
  followUp?: (said: HomeTaskLoop['said'][number]) => string
}

export function inaxStatusLabels(t: Translate): Record<InaxStatus, string> {
  return {
    todo: t('taskLoop.status.todo', 'To do'),
    inProgress: t('taskLoop.status.inProgress', 'In progress'),
    review: t('taskLoop.status.review', 'Review requested'),
    done: t('taskLoop.status.done', 'Done')
  }
}

/** "to <status>", worded per status so Korean gets the right particle. */
export function inaxStatusTo(t: Translate): Record<InaxStatus, string> {
  return {
    todo: t('taskLoop.statusTo.todo', 'to To do'),
    inProgress: t('taskLoop.statusTo.inProgress', 'to In progress'),
    review: t('taskLoop.statusTo.review', 'to Review requested'),
    done: t('taskLoop.statusTo.done', 'to Done')
  }
}

/** A title with its Korean object particle; unchanged in another language or when it does not end in Hangul. */
function asObject(title: string): string {
  const code = title.trim().charCodeAt(title.trim().length - 1) - 0xac00
  if (!getIntlLocaleForCopy('taskLoop.chat.moved').startsWith('ko') || code < 0 || code > 11171) {
    return title
  }
  return `${title.trim()}${code % 28 === 0 ? '를' : '을'}`
}

/** The line a status change by my own hand leaves: in the conversation, and nowhere else. */
export function homeStatusMovedLine(t: Translate, title: string, status: InaxStatus): string {
  return homeMovedToLine(t, title, inaxStatusTo(t)[status])
}

/** The same line for a status worded by its caller ("to On hold"), such as one of inAX's own. */
export function homeMovedToLine(t: Translate, title: string, to: string): string {
  return t('taskLoop.chat.moved', 'Moved {{title}} {{to}}', { title: asObject(title), to })
}

/** The sample tasks' own drafts, by task id. */
const SAMPLE_DRAFTS: Record<string, (t: Translate) => string> = {
  'INAX-132': (t) =>
    t(
      'taskLoop.script.draftQuotes',
      '**Comparing the two vendor quotes (draft)**\n\n- Vendor A: 18.4 million won, delivery in 12 working days, 3 revisions\n- Vendor B: 15.9 million won, delivery in 20 working days, 2 revisions\n\nVendor B costs 2.5 million won less. But vendor B delivers after the campaign starts. I recommend vendor A.'
    ),
  'INAX-133': (t) =>
    t(
      'taskLoop.script.draftSchedule',
      '**Next week’s schedule changes (draft)**\n\nThree changes to make in the campaign calendar.\n\n- Tuesday shoot: 10:00 → 14:00\n- Wednesday draft review: move to Thursday 11:00\n- Friday 15:00 launch check meeting: add'
    ),
  'newsletter-review-f1': (t) =>
    t(
      'taskLoop.script.draftSurvey',
      '**Unsubscribe survey (draft)**\n\nPick why you are leaving.\n\n- The emails come too often\n- The content is not right for me\n- I get the same information somewhere else\n- Another reason (type it)'
    ),
  'newsletter-review-f2': (t) =>
    t(
      'taskLoop.script.draftSendTime',
      '**Send time test (draft)**\n\n- Split the next issue in two groups: 620 people at 08:00, 620 at the usual send time.\n- After 3 days, compare the open rate of the two groups.\n- If the 08:00 group is 2 points higher or more, send at 08:00 from the issue after.'
    ),
  'newsletter-review-f3': (t) =>
    t(
      'taskLoop.script.draftTopics',
      '**Topics for the next issue (draft)**\n\n1. A first look at the year-end promotion: promotion news got the most clicks in the last issue.\n2. The five questions customers asked most this month: the answers come from the inquiries themselves.\n3. Behind the brand renewal: shows the drafts before next month’s launch.'
    )
}

const CHOICE_IDS = ['a', 'b', 'c']

/** What a live loop's agent has said so far: the model's words, and nothing where a step is not written yet. */
function liveScript(task: Pick<HomeTask, 'title'>, loop?: HomeTaskLoop): HomeLoopScript {
  const words = (work?: HomeLoopWork): string => work?.text ?? ''
  return {
    plan: (loop?.plan?.steps ?? []).map((step, index) => `${index + 1}. ${step}`).join('\n'),
    question: loop?.plan?.question ?? '',
    choices: (loop?.plan?.choices ?? []).map((choice, index) => ({
      id: CHOICE_IDS[index],
      label: choice.label,
      ...(choice.recommended ? { recommended: true } : {})
    })),
    draft: words(loop?.work),
    next: '',
    output: homeTaskResultFile(task.title),
    // The result line without its file link, for the day-end card.
    note: words(loop?.work).replace(/\[([^\]]+)\]\(<[^>]*>\)/g, '$1'),
    followUp: (said) => words(said.work)
  }
}

/** The script for one task, as far as my answer has shaped it. */
export function buildHomeLoopScript(
  t: Translate,
  task: HomeTask,
  loop?: HomeTaskLoop
): HomeLoopScript {
  if (loop?.live) {
    return liveScript(task, loop)
  }
  const second = loop?.answer?.choiceId === 'b'
  if (task.id === 'report') {
    const numbers = t(
      'taskLoop.script.reportNumbers',
      '- Visitors: 112% of the target\n- Sign-up conversion: 3.4% (2.9% the month before)\n- Ad spend: 96% of the budget'
    )
    return {
      plan: t(
        'taskLoop.script.reportPlan',
        'This is how I will do it.\n\n1. Collect last month’s campaign numbers: visitors, sign-up conversion, ad spend.\n2. Write the draft of the results report.\n3. Attach the draft to this conversation and to the task.'
      ),
      question: t('taskLoop.script.reportQuestion', 'Should the report include the agency’s fee?'),
      choices: [
        {
          id: 'a',
          label: t('taskLoop.script.reportA', 'Include it'),
          recommended: true
        },
        { id: 'b', label: t('taskLoop.script.reportB', 'Leave it out') }
      ],
      next: '',
      output: t('taskLoop.script.reportOutput', 'Last month’s campaign results report (draft)'),
      draft: `${t(
        'taskLoop.script.reportDraft',
        '**Last month’s campaign results report (draft)**\n\n**Summary**\n\nMore people visited than we aimed for, and more of them signed up. Ad spend stayed inside the budget.'
      )}\n\n${numbers}${second ? '' : `\n${t('taskLoop.script.reportAgency', '- Agency fee: 18% of ad spend')}`}`,
      note: second
        ? t(
            'taskLoop.script.reportNoteWithout',
            'Wrote the draft of last month’s campaign results report: visitors, sign-up conversion and ad spend. The agency’s fee is left out. Please review it.'
          )
        : t(
            'taskLoop.script.reportNote',
            'Wrote the draft of last month’s campaign results report: visitors, sign-up conversion, ad spend and the agency’s fee. Please review it.'
          )
    }
  }
  if (task.id === 'review') {
    return {
      plan: t(
        'taskLoop.script.reviewPlan',
        'This is how I will do it.\n\n1. Look at the two brand guide drafts.\n2. Write down, for each draft, what works and what gets in the way.\n3. Attach the draft of the comment to this conversation and to the task.'
      ),
      question: t('taskLoop.script.reviewQuestion', 'How should the comment be written?'),
      choices: [
        {
          id: 'a',
          label: t('taskLoop.script.reviewA', 'Compare both drafts'),
          recommended: true
        },
        { id: 'b', label: t('taskLoop.script.reviewB', 'Recommend one draft') }
      ],
      next: '',
      output: t('taskLoop.script.reviewOutput', 'Comment on the brand guide drafts (draft)'),
      draft: second
        ? t(
            'taskLoop.script.reviewDraftOne',
            '**Comment on the brand guide drafts (draft)**\n\nI recommend draft 2.\n\n- Its body text is easier to read in long passages.\n- Its accent colour is weak on buttons: raise the contrast one step.\n- Draft 1 has the stronger logo, but its margins are too tight for small sizes.'
          )
        : t(
            'taskLoop.script.reviewDraftBoth',
            '**Comment on the brand guide drafts (draft)**\n\n**Draft 1**\n- Works: the logo is strong and easy to recognise.\n- In the way: the margin around the logo is tight at small sizes.\n\n**Draft 2**\n- Works: the body text reads well in long passages.\n- In the way: the accent colour is weak on buttons.'
          ),
      note: t(
        'taskLoop.script.reviewNote',
        'Wrote the draft of the comment on the two brand guide drafts. Please review it.'
      )
    }
  }
  // A sample task with a draft of its own: what the agent would really bring back for it.
  const own = SAMPLE_DRAFTS[task.id]
  if (!own) {
    return liveScript(task, loop)
  }
  const reader =
    loop?.answer?.choiceId === 'b'
      ? `${t('taskLoop.script.readerTeam', 'Written for the project team to read.')}\n\n`
      : ''
  return {
    plan: t(
      'taskLoop.script.plan',
      'This is how I will do it.\n\n1. Read the task description and what is attached to it.\n2. Write the draft of “{{title}}”.\n3. Attach the draft to this conversation and to the task.',
      { title: task.title }
    ),
    question: t('taskLoop.script.question', 'Who should the draft be written for?'),
    choices: [
      { id: 'a', label: t('taskLoop.script.choiceA', 'For me'), recommended: true },
      { id: 'b', label: t('taskLoop.script.choiceB', 'For the project team') }
    ],
    draft: `${reader}${own(t)}`,
    next: '',
    output: t('taskLoop.script.output', '{{title}} (draft)', { title: task.title }),
    note: t('taskLoop.script.note', 'Wrote the draft of “{{title}}”. Please review it.', {
      title: task.title
    })
  }
}

export const HOME_LOOP_ASKED_ROW = 'loop-asked'
export const HOME_LOOP_MOVED_ROW = 'loop-moved'
export const HOME_LOOP_ANSWER_ROW = 'loop-answer'

function message(
  id: string,
  role: NativeChatMessage['role'],
  at: number,
  text: string
): NativeChatMessage {
  return {
    id,
    role,
    source: 'transcript',
    timestamp: at,
    blocks: [{ type: 'text', text }]
  }
}

/** My answer to the question, in my words or the choice's. */
export function homeLoopAnswerText(script: HomeLoopScript, loop: HomeTaskLoop): string {
  return (
    loop.answer?.text ??
    script.choices.find((entry) => entry.id === loop.answer?.choiceId)?.label ??
    ''
  )
}

/**
 * The conversation so far: what the script has said by `now`, and what I said. The agent states its plan and
 * starts; it asks for no permission at any point. Its question and my answer to it are item rows, drawn
 * between these messages (homeLoopEventTimes).
 */
export function buildHomeLoopTranscript(
  t: Translate,
  task: HomeTask,
  loop: HomeTaskLoop,
  now: number
): NativeChatMessage[] {
  const script = buildHomeLoopScript(t, task, loop)
  const rows = loop.chatOnly
    ? []
    : [
        ...(homeLoopHandedByLine(loop)
          ? []
          : [message('loop-kickoff', 'user', loop.startedAt, homeLoopKickoff(t, task.title))]),
        // A live loop's plan is there once written.
        ...(script.plan ? [message('loop-plan', 'assistant', loop.startedAt + 2, script.plan)] : [])
      ]
  const draftAt = homeLoopDraftAt(loop)
  if (!loop.chatOnly && draftAt !== null && homeLoopReached(loop, draftAt, now)) {
    rows.push(message('loop-draft', 'assistant', draftAt, script.draft ?? script.next))
  }
  const followUps = homeLoopFollowUps(loop)
  loop.said.forEach((said, index) => {
    rows.push(message(`loop-said-${index}`, 'user', said.at, said.text))
    const stepAt = homeLoopStepAt(loop, said)
    if (script.followUp && followUps.includes(said) && homeLoopReached(loop, stepAt, now)) {
      rows.push(message(`loop-said-step-${index}`, 'assistant', stepAt, script.followUp(said)))
    }
    // Only a sample comment with no agent on it gets a reply; a scripted agent promises nothing it does not do,
    // and inAX writes none.
    if (loop.chatOnly && !task.inaxStatus) {
      rows.push(message(`loop-said-reply-${index}`, 'assistant', said.at + 1, homeLoopNoted(t)))
    }
  })
  return rows.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))
}

/** The reply to a sample comment on a task nothing was handed over on. */
/** My hand-over of a task to its agent, when I gave it by 에이전트와 시작 rather than a line of my own. */
export function homeLoopKickoff(t: Translate, title: string): string {
  return t('taskLoop.chat.kickoff', 'Please take this task: {{title}}', { title })
}

export function homeLoopNoted(t: Translate): string {
  return t('taskLoop.chat.notedOnTask', 'I have added it to the activity.')
}

/** When the lines between messages fall: the status I moved at the start, and the agent's question. */
export function homeLoopEventTimes(loop: HomeTaskLoop, now: number): Record<string, number> {
  if (loop.chatOnly) {
    return {}
  }
  const asked = homeLoopQuestionAt(loop)
  return {
    ...(loop.keepStatus ? {} : { [HOME_LOOP_MOVED_ROW]: loop.startedAt + 1 }),
    ...(homeLoopReached(loop, asked, now) ? { [HOME_LOOP_ASKED_ROW]: asked } : {}),
    ...(loop.answer ? { [HOME_LOOP_ANSWER_ROW]: loop.answer.at } : {})
  }
}
