import { ipcRenderer } from 'electron'
import type {
  InaxAccount,
  InaxComment,
  InaxConnection,
  InaxHomeFeed,
  InaxResult,
  InaxTask,
  InaxTeam,
  InaxTeamTask
} from '../../../shared/inax/inax-types'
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
  team: (organizationId: string | null) => Promise<InaxResult<InaxTeam>>
  memberTasks: (organizationId: string, membershipId: string) => Promise<InaxResult<InaxTeamTask[]>>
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
  team: (organizationId) => ipcRenderer.invoke('inax:team', organizationId),
  memberTasks: (organizationId, membershipId) =>
    ipcRenderer.invoke('inax:memberTasks', organizationId, membershipId)
} satisfies PreloadApi['inax']
