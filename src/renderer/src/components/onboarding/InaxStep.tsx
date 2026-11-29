import { Hexagon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useInaxStore } from '@/lib/inax/inax-store'
import { useHomeBoard } from '../home/use-home-board'

/** inAX in the onboarding: its button leaves for the inAX card in Settings; once signed in, what it found. */
export function InaxStep({
  signedIn,
  onSignIn
}: {
  signedIn: boolean
  /** Leaves the onboarding for the inAX card in Settings. */
  onSignIn: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const email = useInaxStore((state) => state.account?.email)
  // 업무 only, as the Work board and Home's Remaining count them: a meeting's question is not one.
  const open = useHomeBoard().view.tasks.filter(
    (task) => !task.done && !task.meetingAsk && !task.pass
  )
  return (
    <div
      className="flex max-w-xl flex-col items-start gap-4 rounded-lg border border-border p-5"
      data-onboarding-inax={signedIn ? 'signed-in' : 'signed-out'}
    >
      <div className="flex items-center gap-3">
        <Hexagon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {t('auto.components.TaskPage.inaxSource', 'inAX')}
          </p>
          {signedIn ? <p className="text-xs text-muted-foreground">{email}</p> : null}
        </div>
      </div>
      {signedIn ? (
        <p role="status" className="text-[15px] leading-relaxed text-foreground">
          {t('taskLoop.onboarding.found', '{{open}} tasks assigned to you · {{due}} due today', {
            open: open.length,
            due: open.filter((task) => task.due === 'today').length
          })}
        </p>
      ) : (
        <Button type="button" data-inax-sign-in="" onClick={onSignIn}>
          {t('auto.components.settings.inaxAccount.signIn', 'Sign in with inAX')}
        </Button>
      )}
    </div>
  )
}
