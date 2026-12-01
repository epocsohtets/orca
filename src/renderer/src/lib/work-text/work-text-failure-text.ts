import type { Translate } from '@/i18n/use-translate'
import type { WorkTextFailureKind } from '../../../../shared/task-agent/work-text-types'

/** What the agent was writing when it stopped. */
export type WorkTextWriting = 'plan' | 'document' | 'minutes' | 'report'

/**
 * What stopped the agent's writing: what I must set up first, or else only what was not written (a retry is the
 * button beside it).
 */
export function workTextFailureText(
  t: Translate,
  kind: WorkTextFailureKind,
  writing: WorkTextWriting
): string {
  if (kind === 'cliMissing') {
    return t('workText.failed.cliMissing', 'Claude Code must be installed.')
  }
  if (kind === 'notSignedIn') {
    return t('workText.failed.notSignedIn', 'You must sign in to Claude.')
  }
  switch (writing) {
    case 'plan':
      return t('workText.failed.plan', 'The plan was not written.')
    case 'document':
      return t('workText.failed.document', 'The result document was not written.')
    case 'minutes':
      return t('workText.failed.minutes', 'The minutes were not written.')
    case 'report':
      return t('workText.failed.report', 'The report draft was not written.')
  }
}
