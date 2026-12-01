import type { Translate } from '@/i18n/use-translate'
import type { WorkTextFailureKind } from '../../../../shared/task-agent/work-text-types'

/** What stopped the agent's writing, and what I do next. */
export function workTextFailureText(t: Translate, kind: WorkTextFailureKind): string {
  switch (kind) {
    case 'cliMissing':
      return t(
        'workText.failed.cliMissing',
        'Claude Code is not on this computer. Install it, then try again.'
      )
    case 'notSignedIn':
      return t(
        'workText.failed.notSignedIn',
        'Claude is signed out. Sign in to Claude, then try again.'
      )
    case 'timeout':
      return t('workText.failed.timeout', 'Claude did not answer in time. Try again later.')
    case 'invalid':
    case 'failed':
      return t('workText.failed.other', 'Claude could not write this. Try again later.')
  }
}
