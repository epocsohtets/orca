import { finishPendingInaxTasks } from './meeting-recording-end'
import { useMeetings, type MeetingsState } from './meetings-store'

// The persisted shape's version (meetings-store): a copy of another shape is not read.
const VERSION = 6

/**
 * This window's storage reaches the disk late (Chromium batches it, a minute or more when it is written often),
 * so a crash takes back what was done last: an ended meeting, its minutes, the inAX ids of its tasks. Every
 * change is therefore copied to disk through main at once, and a start that finds the copy newer than what the
 * window kept takes the copy. Then the tasks a crash left unmade on inAX are finished.
 */
async function startFromCopy(): Promise<void> {
  const copy = await window.api.inax.keptMeetings().catch(() => null)
  if (copy?.version === VERSION && copy.copyAt > useMeetings.getState().copyAt) {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: this store's own state, written below by the same version of the shape
    useMeetings.setState(copy.state as Partial<MeetingsState>)
  }
  let copied = ''
  const keep = (state: MeetingsState): void => {
    const { focus: _focus, composing: _composing, copyAt: _copyAt, ...kept } = state
    const json = JSON.stringify(kept)
    if (json === copied) {
      return
    }
    copied = json
    const copyAt = Date.now()
    // Seen again by this listener, and unchanged by the stamp alone.
    useMeetings.setState({ copyAt })
    void window.api.inax.keepMeetings({ version: VERSION, copyAt, state: { ...kept, copyAt } })
  }
  useMeetings.subscribe(keep)
  keep(useMeetings.getState())
  finishPendingInaxTasks()
  // Loaded here so the sidebar's 회의 rows open their meetings from the start.
  void import('./meeting-report')
}

if (typeof window !== 'undefined' && window.api?.inax) {
  void startFromCopy()
}
