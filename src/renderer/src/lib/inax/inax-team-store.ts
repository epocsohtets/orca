import { create } from 'zustand'
import type { InaxError, InaxTeam, InaxTeamTask } from '../../../../shared/inax/inax-types'
import { useInaxStore } from './inax-store'

type InaxTeamState = {
  /** The organization as inAX last answered; kept for the app session and shown first on the next open. */
  team: InaxTeam | null
  /** A read is on its way. */
  loading: boolean
  error: InaxError | null
  /** A member's 업무, by `<organizationId>\0<membershipId>`, as last read. */
  memberTasks: Record<string, InaxTeamTask[]>
}

export const useInaxTeam = create<InaxTeamState>(() => ({
  team: null,
  loading: false,
  error: null,
  memberTasks: {}
}))

export const memberTasksKey = (organizationId: string, membershipId: string): string =>
  `${organizationId}\u0000${membershipId}`

/** Reads the team again; what was read before stays on screen until the answer comes. */
export async function loadInaxTeam(organizationId?: string | null): Promise<void> {
  const wanted = organizationId ?? useInaxTeam.getState().team?.organizationId ?? null
  useInaxTeam.setState({ loading: true })
  const result = await window.api.inax.team(wanted)
  useInaxTeam.setState(
    result.ok
      ? { team: result.value, loading: false, error: null }
      : { loading: false, error: result.error }
  )
}

export async function loadInaxMemberTasks(
  organizationId: string,
  membershipId: string
): Promise<void> {
  const result = await window.api.inax.memberTasks(organizationId, membershipId)
  if (result.ok) {
    useInaxTeam.setState((state) => ({
      memberTasks: {
        ...state.memberTasks,
        [memberTasksKey(organizationId, membershipId)]: result.value
      }
    }))
  }
}

// Another account must not see the last one's team.
useInaxStore.subscribe((state, prev) => {
  if (state.account?.membershipId !== prev.account?.membershipId) {
    useInaxTeam.setState({ team: null, error: null, memberTasks: {} })
  }
})
