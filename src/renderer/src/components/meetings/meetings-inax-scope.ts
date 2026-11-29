import { useInaxStore } from '@/lib/inax/inax-store'
import { MAKO, useInaxMeetingPeople } from './meeting-people'
import { initialState, isScheduledMeeting, setViewer, useMeetings } from './meetings-store'

/** Signed in, I am the inAX account and the people are my organization's there; signed out, the sample team. */
async function scopePeopleToInax(real: boolean): Promise<void> {
  const account = useInaxStore.getState().account
  if (!real || !account) {
    useInaxMeetingPeople.setState({ people: null })
    if (useMeetings.getState().viewerId !== MAKO) {
      setViewer(MAKO)
    }
    return
  }
  if (useMeetings.getState().viewerId !== account.membershipId) {
    setViewer(account.membershipId)
  }
  useMeetings.setState({ day: new Date().setHours(0, 0, 0, 0) })
  const me = { id: account.membershipId, name: account.name, role: '' }
  useInaxMeetingPeople.setState({ people: [me] })
  // My primary organization's people, as the team view reads them.
  const result = await window.api.inax.team(null)
  if (result.ok) {
    const others = result.value.members.filter((member) => member.membershipId !== me.id)
    useInaxMeetingPeople.setState({
      people: [
        me,
        ...others.map((member) => ({
          id: member.membershipId,
          name: member.name,
          role: member.position ?? ''
        }))
      ]
    })
  }
}

/** Signed in to real inAX, only the meetings made in the app stay: no sample meeting, minutes, notice or
 *  meeting-agent message anywhere. Signed out, the sample comes back beside them. */
export function scopeMeetingsToInax(real: boolean): void {
  void scopePeopleToInax(real)
  const { meetings, tasks, asks, selectedId, seen } = useMeetings.getState()
  const sample = (meetingId: string): boolean => !isScheduledMeeting(meetingId)
  if (real) {
    if (meetings.some((m) => sample(m.id)) || tasks.some((task) => sample(task.meetingId))) {
      useMeetings.setState({
        meetings: meetings.filter((m) => !sample(m.id)),
        tasks: tasks.filter((task) => !sample(task.meetingId)),
        asks: asks.filter((ask) => !sample(ask.meetingId)),
        selectedId: selectedId && sample(selectedId) ? null : selectedId
      })
    }
    return
  }
  if (!meetings.some((m) => sample(m.id))) {
    const fresh = initialState()
    useMeetings.setState({
      meetings: [...fresh.meetings, ...meetings],
      tasks: [...fresh.tasks, ...tasks],
      seen: [...new Set([...seen, ...fresh.seen])]
    })
  }
}
