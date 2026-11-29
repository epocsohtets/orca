import { initialState, isScheduledMeeting, useMeetings } from './meetings-store'

/** Signed in to real inAX, only the meetings made in the app stay: no sample meeting, minutes, notice or
 *  meeting-agent message anywhere. Signed out, the sample comes back beside them. */
export function scopeMeetingsToInax(real: boolean): void {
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
