import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import type { WorkTextFailure, WorkTextUsage } from '../../shared/task-agent/work-text-types'
import {
  claudeBackgroundArgs,
  claudeTextGenerationToolArgs
} from '../../shared/text-generation/launch/claude-background-run-isolation'
import { resolveClaudeCommand } from '../codex-cli/command'
import {
  prepareLocalCommitMessageAgentEnv,
  type CommitMessageAgentEnvironmentResolvers
} from '../text-generation/execution/commit-message-agent-environment'
import { spawnSourceControlAgent } from '../text-generation/execution/source-control-agent-launch'
import { killSourceControlAgentProcess } from '../text-generation/execution/source-control-agent-termination'
import type { SpawnSourceControlAgent } from '../text-generation/source-control-text-generation-types'

// The account's alias, as Orca's other text generation names models: a provider may refuse a version id.
export const WORK_TEXT_MODEL = 'opus'
export const WORK_TEXT_EFFORT = 'low'
export const WORK_TEXT_TIMEOUT_MS = 150_000
/** A reply longer than this is not a document of this app: the run is stopped. */
export const WORK_TEXT_MAX_OUTPUT_CHARS = 200_000

export type ClaudeTextRequest = {
  system: string
  prompt: string
  /** The reply so far, each time more of it arrives. */
  onText?: (soFar: string) => void
}

export type ClaudeTextOutcome =
  | { ok: true; text: string; usage: Omit<WorkTextUsage, 'calls'> }
  | { ok: false; error: WorkTextFailure }

export type ClaudeTextRun = (request: ClaudeTextRequest) => Promise<ClaudeTextOutcome>

/** Print mode, one turn, no tools and no session kept: the model only writes, the app does the rest. */
export function claudeTextArgs(system: string): string[] {
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--model',
    WORK_TEXT_MODEL,
    '--effort',
    WORK_TEXT_EFFORT,
    ...claudeTextGenerationToolArgs({ toolFree: true }),
    ...claudeBackgroundArgs(),
    // No project or user instructions: the prompt is the whole brief.
    '--setting-sources',
    '',
    '--system-prompt',
    system,
    '--no-session-persistence',
    '--max-turns',
    '1'
  ]
}

const failure = (kind: WorkTextFailure['kind'], message: string): ClaudeTextOutcome => ({
  ok: false,
  error: { kind, message }
})

const SIGNED_OUT = /not logged in|\/login|invalid api key|authentication/i

type StreamState = { text: string; signedOut: boolean; outcome: ClaudeTextOutcome | null }

/** The fields this reads of a stream-json line; any of them may be absent. */
type StreamLine = {
  type?: string
  subtype?: string
  is_error?: boolean
  result?: unknown
  error?: string
  event?: { delta?: { type?: string; text?: string } }
  usage?: Record<string, number | undefined>
  modelUsage?: Record<string, unknown>
}

/** One line of the CLI's stream-json output, folded into what the run has so far. */
export function readClaudeStreamLine(state: StreamState, line: string, startedAt: number): void {
  let event: StreamLine
  try {
    event = JSON.parse(line)
  } catch {
    return
  }
  if (event.type === 'stream_event' && event.event?.delta?.type === 'text_delta') {
    state.text += event.event.delta.text ?? ''
    return
  }
  if (event.type === 'assistant' && event.error === 'authentication_failed') {
    state.signedOut = true
    return
  }
  if (event.type !== 'result') {
    return
  }
  const result = typeof event.result === 'string' ? event.result : ''
  if (event.is_error || event.subtype !== 'success') {
    state.outcome =
      state.signedOut || SIGNED_OUT.test(result)
        ? failure('notSignedIn', result || 'Not signed in to Claude')
        : failure('failed', result || String(event.subtype ?? 'Claude returned an error'))
    return
  }
  const usage = event.usage ?? {}
  state.outcome = {
    ok: true,
    text: result || state.text,
    usage: {
      model: Object.keys(event.modelUsage ?? {})[0] ?? WORK_TEXT_MODEL,
      ms: Date.now() - startedAt,
      inputTokens:
        (usage.input_tokens ?? 0) +
        (usage.cache_creation_input_tokens ?? 0) +
        (usage.cache_read_input_tokens ?? 0),
      outputTokens: usage.output_tokens ?? 0
    }
  }
}

/** Runs the user's own `claude`, with the account Orca's chats use, on this computer. */
export function createClaudeTextRun(deps: {
  getAgentEnvResolvers: () => CommitMessageAgentEnvironmentResolvers | undefined
  spawnAgent?: SpawnSourceControlAgent
  timeoutMs?: number
}): ClaudeTextRun {
  return async (request) => {
    const prepared = await prepareLocalCommitMessageAgentEnv('claude', deps.getAgentEnvResolvers())
    if (!prepared.ok) {
      return failure('notSignedIn', prepared.error)
    }
    const env = prepared.env ?? process.env
    const binary = resolveClaudeCommand({ pathEnv: env.PATH ?? null, homePath: env.HOME })
    if (!isAbsolute(binary)) {
      return failure('cliMissing', 'Claude Code is not installed on this computer')
    }
    // One empty folder for every run, so the CLI reads no project.
    const cwd = join(tmpdir(), 'orca-work-text')
    await mkdir(cwd, { recursive: true })
    const startedAt = Date.now()
    return new Promise<ClaudeTextOutcome>((resolve) => {
      let child: ReturnType<SpawnSourceControlAgent>
      try {
        child = (deps.spawnAgent ?? spawnSourceControlAgent)({
          binary,
          args: claudeTextArgs(request.system),
          cwd,
          env,
          stdinMode: 'pipe',
          useCwdForNative: true
        })
      } catch (error) {
        resolve(failure('cliMissing', error instanceof Error ? error.message : String(error)))
        return
      }
      const state: StreamState = { text: '', signedOut: false, outcome: null }
      let pending = ''
      let stderr = ''
      let settled = false
      const settle = (outcome: ClaudeTextOutcome, stop: boolean): void => {
        if (settled) {
          return
        }
        settled = true
        clearTimeout(timer)
        if (stop) {
          void killSourceControlAgentProcess(child).catch(() => undefined)
        }
        resolve(outcome)
      }
      const timer = setTimeout(
        () => settle(failure('timeout', 'Claude took too long to answer'), true),
        deps.timeoutMs ?? WORK_TEXT_TIMEOUT_MS
      )
      child.stdout?.on('data', (chunk: Buffer) => {
        pending += chunk.toString('utf8')
        const lines = pending.split('\n')
        pending = lines.pop() ?? ''
        const before = state.text.length
        for (const line of lines) {
          readClaudeStreamLine(state, line, startedAt)
        }
        if (state.text.length > WORK_TEXT_MAX_OUTPUT_CHARS) {
          settle(failure('failed', 'Claude wrote more than this app reads'), true)
        } else if (state.text.length > before) {
          request.onText?.(state.text)
        }
      })
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString('utf8')).slice(-2000)
      })
      child.on('error', (error: NodeJS.ErrnoException) =>
        settle(failure(error.code === 'ENOENT' ? 'cliMissing' : 'failed', error.message), false)
      )
      child.on('close', () => {
        if (pending) {
          readClaudeStreamLine(state, pending, startedAt)
        }
        settle(
          state.outcome ??
            (SIGNED_OUT.test(stderr)
              ? failure('notSignedIn', stderr.trim())
              : failure('failed', stderr.trim() || 'Claude ended without an answer')),
          false
        )
      })
      child.stdin?.on('error', () => undefined)
      child.stdin?.end(request.prompt)
    })
  }
}
