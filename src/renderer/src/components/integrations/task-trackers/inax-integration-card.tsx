import { useEffect, useId, useState } from 'react'
import { ExternalLink, Hexagon, LoaderCircle, Lock, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { useMountedRef } from '@/hooks/useMountedRef'
import {
  connectInax,
  disconnectInax,
  refreshInaxConnection,
  useInaxStore
} from '@/lib/inax/inax-store'
import type { InaxError } from '../../../../../shared/inax/inax-types'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'
import { useIntegrationSubordinateRowClass } from '../presentation/integration-card-presentation'
import { openInaxTask } from '@/components/task-page/inax/inax-source-selection'
import { InaxErrorLine } from './inax-error-line'
import { INAX_INTEGRATION_SECTION_ID } from './task-provider-integration-section-ids'

/** inAX in Task providers: sign in with a personal API token, see the account, go to its tasks, sign out. */
export function InaxIntegrationCard(): React.JSX.Element {
  const t = useTranslate()
  const connection = useInaxStore((state) => state.connection)
  const account = useInaxStore((state) => state.account)
  const error = useInaxStore((state) => state.error)
  const tokenPageUrl = useInaxStore((state) => state.tokenPageUrl)
  const connected = connection === 'signedIn'
  const subordinateRowClass = useIntegrationSubordinateRowClass('flex items-center gap-3')
  const mountedRef = useMountedRef()
  const tokenId = useId()
  const errorId = useId()
  const [token, setToken] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<InaxError | null>(null)

  useEffect(() => {
    void refreshInaxConnection()
  }, [])

  const signIn = async (): Promise<void> => {
    if (!token.trim() || connecting) {
      return
    }
    setConnecting(true)
    setConnectError(null)
    const failure = await connectInax(token)
    if (!mountedRef.current) {
      return
    }
    setConnecting(false)
    setConnectError(failure)
    if (!failure) {
      setToken('')
    }
  }

  return (
    <IntegrationCardShell
      settingsSectionId={INAX_INTEGRATION_SECTION_ID}
      icon={<Hexagon className="size-5" />}
      name="inAX"
      description={
        connected
          ? t('auto.components.settings.inaxAccount.providerConnected', '1 account connected')
          : t(
              'taskLoop.settings.cardDescription',
              'Sign in and your tasks appear on Home and in Tasks.'
            )
      }
      checking={connection === 'unknown'}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={
        connected
          ? t(
              'auto.components.settings.task.tracker.integration.cards.statusConnected',
              'Connected'
            )
          : t(
              'auto.components.settings.task.tracker.integration.cards.statusNotConnected',
              'Not connected'
            )
      }
      actions={
        connected ? (
          <Button size="sm" variant="outline" onClick={() => openInaxTask(null)}>
            {t('taskLoop.settings.viewTasks', 'See my work')}
          </Button>
        ) : null
      }
    >
      <IntegrationCardDetails>
        {connected ? (
          <div className={subordinateRowClass} data-inax-account="">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                {account?.name || t('auto.components.TaskPage.inaxSource', 'inAX')}
              </p>
              {account?.email || account?.workspace ? (
                <p className="truncate text-xs text-muted-foreground">
                  {[account.email, account.workspace].filter(Boolean).join(' · ')}
                </p>
              ) : null}
            </div>
            {error ? <InaxErrorLine error={error} className="max-w-[220px] shrink" /> : null}
            <button
              type="button"
              onClick={() => void disconnectInax()}
              aria-label={t(
                'auto.components.settings.task.tracker.integration.cards.dd3529015d',
                'Disconnect {{value0}}',
                { value0: account?.name || t('auto.components.TaskPage.inaxSource', 'inAX') }
              )}
              className="rounded-md p-1 text-muted-foreground/50 transition-colors hover:text-destructive"
            >
              <Unlink className="size-3.5" />
            </button>
          </div>
        ) : connection === 'signedOut' ? (
          <form
            className="space-y-2"
            data-inax-sign-in-form=""
            onSubmit={(event) => {
              event.preventDefault()
              void signIn()
            }}
          >
            <Label htmlFor={tokenId} variant="settings">
              {t('inax.signIn.tokenLabel', 'Personal API token')}
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id={tokenId}
                type="password"
                autoComplete="off"
                placeholder={t('inax.signIn.tokenPlaceholder', 'inax_pat_...')}
                value={token}
                disabled={connecting}
                aria-invalid={connectError !== null}
                aria-describedby={connectError ? errorId : undefined}
                onChange={(event) => {
                  setToken(event.target.value)
                  setConnectError(null)
                }}
              />
              <Button type="submit" size="sm" disabled={!token.trim() || connecting}>
                {connecting ? <LoaderCircle className="size-4 animate-spin" /> : null}
                {t('auto.components.settings.inaxAccount.signIn', 'Sign in with inAX')}
              </Button>
            </div>
            {connectError ? <InaxErrorLine id={errorId} error={connectError} /> : null}
            {tokenPageUrl ? (
              <Button
                type="button"
                variant="link"
                size="inlineText"
                data-inax-token-page=""
                onClick={() => openAppHttpLink(tokenPageUrl, { destination: 'system' })}
              >
                <ExternalLink />
                {t('inax.signIn.where', 'Create a token in inAX settings.')}
              </Button>
            ) : null}
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
              <Lock className="size-3 shrink-0" />
              {t('inax.signIn.storage', 'The token is stored encrypted on this device.')}
            </p>
          </form>
        ) : null}
      </IntegrationCardDetails>
    </IntegrationCardShell>
  )
}
