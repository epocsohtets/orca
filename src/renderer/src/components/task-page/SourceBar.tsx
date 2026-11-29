import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { X, ExternalLink, Hexagon } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/class-names'
import { LinearScopeSelector } from '@/components/task-page/source-selection/linear-scope-selector'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem
} from '@/components/ui/select'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useInaxSelected, useInaxSourceSelection } from './inax/inax-source-selection'
import { useAppStore } from '@/store'
import { InaxDemoNote } from './inax/InaxDemoNote'
import { useInaxStore } from '@/lib/inax/inax-store'
import { worksWithoutCode } from '../../../../shared/settings/work-styles'

function sourceButtonClass(active: boolean, disabled?: boolean): string {
  return cn(
    'group flex h-8 w-8 items-center justify-center rounded-md border transition',
    active
      ? 'border-foreground/40 bg-muted/70 text-foreground shadow-sm'
      : 'border-border/40 bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground',
    disabled && 'cursor-not-allowed opacity-55'
  )
}
export function TaskPageSourceBar({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element | null {
  const t = useTranslate()
  const inaxReal = useInaxStore((state) => state.connection === 'signedIn')
  const inaxSelected = useInaxSelected()
  // Code hosts are not this person's trackers when they chose to work without code.
  const withoutCode = useAppStore((state) => worksWithoutCode(state.settings))
  const {
    openTaskPage,
    closeTaskPage,
    updateSettings,
    selectJiraSite,
    linearConnected,
    jiraConnected,
    linearWorkspaces,
    selectedLinearWorkspaceId,
    jiraSites,
    selectedJiraSiteId,
    visibleSourceOptions,
    taskSource,
    taskSourceAvailabilityNoticeByProvider,
    taskSourceContextSummary,
    taskSourceManuallyChangedRef,
    setSelectedJiraIssueKey,
    setSelectedJiraIssueFallback,
    setJiraIssues,
    setJiraLoading,
    setJiraError,
    defaultLinearTeamSelection,
    linearTeamSelection,
    linearTeamOptions,
    selectedLinearTeamForExternalLink,
    setLinearConnectOpen,
    handleLinearWorkspaceChange,
    handleLinearTeamSelectionChange,
    handleLinearScopeOpen
  } = model
  return (
    <div className="flex items-center justify-between gap-2">
      <div
        className="flex min-w-0 flex-wrap items-center gap-2"
        data-contextual-tour-target="tasks-source-filters"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 rounded-full"
              onClick={closeTaskPage}
              aria-label={t('auto.components.TaskPage.1a06219d5c', 'Close tasks')}
            >
              <X className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {t('auto.components.TaskPage.4826fd1ad8', 'Close · Esc')}
          </TooltipContent>
        </Tooltip>
        <div className="mx-1 h-5 w-px bg-border/50" aria-hidden />
        {/* inAX carries its name: a bare icon reads as nothing to someone who has never seen it. */}
        <button
          type="button"
          onClick={() => useInaxSourceSelection.setState({ selected: true, taskId: null })}
          data-task-source="inax"
          aria-pressed={inaxSelected}
          className={cn(
            sourceButtonClass(inaxSelected),
            'w-auto gap-1.5 px-2.5 text-xs font-medium'
          )}
        >
          <Hexagon className="size-3.5" />
          {t('auto.components.TaskPage.inaxSource', 'inAX')}
        </button>
        {visibleSourceOptions
          .filter((source) => !withoutCode || (source.id !== 'github' && source.id !== 'gitlab'))
          .map((source) => {
            const active = !inaxSelected && taskSource === source.id
            const sourceAvailabilityNotice =
              taskSourceAvailabilityNoticeByProvider[source.id] ?? null
            const sourceDisabled = source.disabled || sourceAvailabilityNotice?.blocking
            return (
              <Tooltip key={source.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    disabled={sourceDisabled}
                    onClick={() => {
                      if (sourceAvailabilityNotice?.blocking) {
                        return
                      }
                      useInaxSourceSelection.setState({ selected: false })
                      taskSourceManuallyChangedRef.current = true
                      openTaskPage(
                        {
                          taskSource: source.id
                        },
                        {
                          recordTasksInteraction: false
                        }
                      )
                      void updateSettings({
                        defaultTaskSource: source.id
                      }).catch(() => {
                        toast.error(
                          t(
                            'auto.components.TaskPage.609532fae7',
                            'Failed to save default task source.'
                          )
                        )
                      })
                    }}
                    data-task-source={source.id}
                    aria-label={sourceAvailabilityNotice?.label ?? source.label}
                    aria-pressed={active}
                    className={sourceButtonClass(active, sourceDisabled)}
                  >
                    <source.Icon className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {sourceAvailabilityNotice?.label ?? source.label}
                </TooltipContent>
              </Tooltip>
            )
          })}
        {inaxSelected ? (
          // Says once what inAX is and whose list this is; signed in, the Work page's 내 업무 | 팀 says it.
          inaxReal ? null : (
            <>
              <p
                className="min-w-0 truncate px-1 text-xs text-muted-foreground"
                data-inax-source-note=""
              >
                {t('taskLoop.source.chip', 'inAX · my work')}
              </p>
              <InaxDemoNote />
            </>
          )
        ) : (
          <div
            className="hidden min-w-0 max-w-[min(420px,40vw)] items-center rounded-md border border-border/50 bg-muted/35 px-2 py-1 text-xs text-muted-foreground sm:flex"
            title={taskSourceContextSummary.title}
          >
            <span className="truncate">{taskSourceContextSummary.label}</span>
          </div>
        )}
      </div>
      {!inaxSelected && taskSource === 'linear' && linearConnected ? (
        <div className="flex items-center gap-2">
          <LinearScopeSelector
            workspaces={linearWorkspaces}
            selectedWorkspaceId={selectedLinearWorkspaceId}
            teams={linearTeamOptions}
            selectedTeamIds={linearTeamSelection}
            teamSelectionIsStickyAll={defaultLinearTeamSelection == null}
            onWorkspaceChange={handleLinearWorkspaceChange}
            onTeamSelectionChange={handleLinearTeamSelectionChange}
            onAddTeamAccess={() => setLinearConnectOpen(true)}
            onOpen={handleLinearScopeOpen}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={(event) => {
                  if (!selectedLinearTeamForExternalLink?.url) {
                    return
                  }
                  openAppHttpLink(selectedLinearTeamForExternalLink.url, { event })
                }}
                disabled={!selectedLinearTeamForExternalLink}
                aria-label={
                  selectedLinearTeamForExternalLink
                    ? t('auto.components.TaskPage.246bd64aed', 'Open {{value0}} in Linear', {
                        value0: selectedLinearTeamForExternalLink.name
                      })
                    : t(
                        'auto.components.TaskPage.8029e2bd4d',
                        'Select one Linear team to open in Linear'
                      )
                }
                className="h-8 w-8 rounded-md border-border/50 bg-muted/50 text-foreground shadow-sm transition hover:bg-muted/50"
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {selectedLinearTeamForExternalLink
                ? t('auto.components.TaskPage.246bd64aed', 'Open {{value0}} in Linear', {
                    value0: selectedLinearTeamForExternalLink.name
                  })
                : t('auto.components.TaskPage.2af3ab5c58', 'Select one team to open in Linear')}
            </TooltipContent>
          </Tooltip>
        </div>
      ) : null}
      {!inaxSelected && taskSource === 'jira' && jiraConnected ? (
        <div className="flex items-center gap-2">
          {jiraSites.length > 1 ? (
            <Select
              value={selectedJiraSiteId ?? undefined}
              onValueChange={(value) => {
                setSelectedJiraIssueKey(null)
                setSelectedJiraIssueFallback(null)
                setJiraIssues([])
                setJiraError(null)
                setJiraLoading(true)
                void selectJiraSite(value).catch(() => {
                  toast.error(
                    t('auto.components.TaskPage.d09b7631b7', 'Failed to switch Jira site.')
                  )
                })
              }}
            >
              <SelectTrigger className="h-8 w-[220px] rounded-md border-border/50 bg-muted/50 text-xs font-medium shadow-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t('auto.components.TaskPage.e592d99051', 'All Jira sites')}
                </SelectItem>
                {jiraSites.map((site) => (
                  <SelectItem key={site.id} value={site.id}>
                    {site.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
