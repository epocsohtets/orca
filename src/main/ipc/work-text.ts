import { join } from 'node:path'
import { app } from 'electron'
import type { WorkTextRequest, WorkTextResult } from '../../shared/task-agent/work-text-types'
import type { CommitMessageAgentEnvironmentResolvers } from '../text-generation/execution/commit-message-agent-environment'
import { registerLazyIpcHandleGroup } from './lazy-ipc-handle-group'

export const WORK_TEXT_IPC_CHANNELS = ['workText:write'] as const
export const WORK_TEXT_PROGRESS_CHANNEL = 'workText:progress'

/** The task agent's and the meeting agent's texts, written by the user's own Claude; nothing here writes a file. */
export function registerLazyWorkTextHandlers(
  agentEnvResolvers?: CommitMessageAgentEnvironmentResolvers
): void {
  registerLazyIpcHandleGroup(WORK_TEXT_IPC_CHANNELS, async (registrar) => {
    const [{ createClaudeTextRun }, { writeWorkText }, { keptWorkText }] = await Promise.all([
      import('../task-agent/claude-text-run'),
      import('../task-agent/work-text-service'),
      import('../task-agent/work-text-kept')
    ])
    const run = createClaudeTextRun({ getAgentEnvResolvers: () => agentEnvResolvers })
    registrar.handle(
      'workText:write',
      async (
        event,
        request: WorkTextRequest,
        requestId: unknown
      ): Promise<WorkTextResult<unknown>> => {
        const write = (): Promise<WorkTextResult<unknown>> =>
          writeWorkText(run, request, (soFar) => {
            if (!event.sender.isDestroyed()) {
              event.sender.send(WORK_TEXT_PROGRESS_CHANNEL, requestId, soFar)
            }
          })
        try {
          return 'keep' in request && request.keep
            ? await keptWorkText(
                join(app.getPath('userData'), 'work-text-kept'),
                `${request.kind}:${request.keep}`,
                write
              )
            : await write()
        } catch (error) {
          return {
            ok: false,
            error: {
              kind: 'failed',
              message: error instanceof Error ? error.message : String(error)
            }
          }
        }
      }
    )
  })
}
