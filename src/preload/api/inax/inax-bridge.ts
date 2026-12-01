import { ipcRenderer } from 'electron'
import type {
  InaxAccount,
  InaxCalendarEvent,
  InaxComment,
  InaxConnection,
  InaxHomeFeed,
  InaxResult,
  InaxTask,
  InaxTaskCreate,
  InaxTeam,
  InaxTeamTask
} from '../../../shared/inax/inax-types'
import type {
  SettlementOutlierRule,
  SettlementSummary
} from '../../../shared/task-agent/task-agent-types'
import type { PreloadApi } from '../../api-types'

export type InaxApi = {
  getConnection: () => Promise<InaxConnection>
  connect: (token: string) => Promise<InaxResult<InaxAccount>>
  disconnect: () => Promise<void>
  listTasks: () => Promise<InaxResult<InaxTask[]>>
  setStatus: (taskId: string, status: string) => Promise<InaxResult<InaxTask>>
  listComments: (taskId: string) => Promise<InaxResult<InaxComment[]>>
  addComment: (taskId: string, text: string) => Promise<InaxResult<void>>
  homeFeed: () => Promise<InaxResult<InaxHomeFeed>>
  /** My calendar events from `startMs` up to `endMs`. */
  calendar: (startMs: number, endMs: number) => Promise<InaxResult<InaxCalendarEvent[]>>
  team: (organizationId: string | null) => Promise<InaxResult<InaxTeam>>
  memberTasks: (organizationId: string, membershipId: string) => Promise<InaxResult<InaxTeamTask[]>>
  createTask: (input: InaxTaskCreate) => Promise<InaxResult<InaxTask>>
  /** Null when the folder holds no workbook to read. */
  summarizeSettlement: (
    folder: string,
    rule: SettlementOutlierRule
  ) => Promise<InaxResult<SettlementSummary | null>>
  /** True once after `pnpm demo:reset`: this start clears the demo's own state. */
  takeDemoReset: () => Promise<boolean>
}

export const inaxApi = {
  getConnection: () => ipcRenderer.invoke('inax:getConnection'),
  connect: (token) => ipcRenderer.invoke('inax:connect', token),
  disconnect: () => ipcRenderer.invoke('inax:disconnect'),
  listTasks: () => ipcRenderer.invoke('inax:listTasks'),
  setStatus: (taskId, status) => ipcRenderer.invoke('inax:setStatus', taskId, status),
  listComments: (taskId) => ipcRenderer.invoke('inax:listComments', taskId),
  addComment: (taskId, text) => ipcRenderer.invoke('inax:addComment', taskId, text),
  homeFeed: () => ipcRenderer.invoke('inax:homeFeed'),
  calendar: (startMs, endMs) => ipcRenderer.invoke('inax:calendar', startMs, endMs),
  team: (organizationId) => ipcRenderer.invoke('inax:team', organizationId),
  memberTasks: (organizationId, membershipId) =>
    ipcRenderer.invoke('inax:memberTasks', organizationId, membershipId),
  createTask: (input) => ipcRenderer.invoke('inax:createTask', input),
  summarizeSettlement: (folder, rule) =>
    ipcRenderer.invoke('inax:summarizeSettlement', folder, rule),
  takeDemoReset: () => ipcRenderer.invoke('inax:takeDemoReset')
} satisfies PreloadApi['inax']
