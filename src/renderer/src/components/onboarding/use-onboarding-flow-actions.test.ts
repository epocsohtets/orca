// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ launch: vi.fn(), openHomePage: vi.fn() }))

vi.mock('@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab', () => ({
  launchAgentInNewTabWithOutcome: mocks.launch,
  launchAgentInNewTab: mocks.launch
}))
vi.mock('@/store/index', () => ({
  useAppStore: { getState: () => ({ openHomePage: mocks.openHomePage }) }
}))
vi.mock('@/diagnostics/telemetry/telemetry', () => ({ track: vi.fn() }))

import { useOnboardingFlowActions } from './use-onboarding-flow-actions'
import { STEPS } from './use-onboarding-flow-types'

// A fresh profile's active workspace is the home folder; an agent started there waits on Claude's folder trust.
function renderActions(stepId: (typeof STEPS)[number]['id']) {
  const closeWith = vi.fn(async () => true)
  const openModal = vi.fn()
  const { result } = renderHook(() =>
    useOnboardingFlowActions({
      busyLabel: null,
      setBusyLabel: vi.fn(),
      setError: vi.fn(),
      currentStep: STEPS.find((step) => step.id === stepId)!,
      consumeStepDurationMs: () => 0,
      trackTaskSourcesSnapshot: vi.fn(),
      settings: null,
      persistCurrentStep: async () => ({ ok: true }),
      selectedWorkspaceId: 'home-folder::~',
      closeWith,
      openModal,
      getNextStepIndex: (index) => index + 1,
      onOnboardingChange: vi.fn(),
      stepIndex: STEPS.findIndex((step) => step.id === stepId),
      setStepIndex: vi.fn(),
      selectedAgent: 'claude',
      agentSurface: 'terminal',
      themeLookBaseline: null,
      setTheme: vi.fn(),
      updateSettings: vi.fn(),
      skipOptions: { skipIntegrations: true, skipWindowsTerminal: true }
    })
  )
  return { actions: result.current, closeWith, openModal }
}

describe('leaving onboarding', () => {
  it.each(['work_style', 'agent', 'theme'] as const)(
    'from %s by Set up later, Skip or finishing lands on Home and starts no agent',
    async (stepId) => {
      for (const leave of ['setUpLater', 'dismissOnboarding', 'next'] as const) {
        mocks.openHomePage.mockClear()
        const { actions, closeWith, openModal } = renderActions(
          leave === 'next' ? 'notifications' : stepId
        )
        await act(async () => {
          await actions[leave]()
        })
        expect(closeWith).toHaveBeenCalledTimes(1)
        expect(mocks.openHomePage).toHaveBeenCalledTimes(1)
        expect(openModal).not.toHaveBeenCalled()
      }
      expect(mocks.launch).not.toHaveBeenCalled()
    }
  )
})
