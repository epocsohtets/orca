#!/usr/bin/env node
// Clears the 2026-11-30 PoC demo's own state from a closed profile; the next start finishes it in the app.
import { existsSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const USAGE = `Usage: pnpm demo:reset [<profile dir>]   (default: ORCA_FRESH_PROFILE_DIR)

Run with the app closed. The next start of that profile removes, in the app:
  - meetings and the meeting agent's chats (회의록: …)      localStorage orca.poc.meetings.v2
  - task loops, answers, 내 확인 필요 questions, day record  localStorage orca.poc.home-board.v3
  - item numbers (#188 …)                                  localStorage orca.poc.home-item-numbers.v1
  - task and meeting workspaces with their chats, and their folders (to the Trash):
    <work folder>/inax-tasks, <work folder>/orca-sample-tasks, <work folder>/orca-meetings
Removed at once, by this script:
  - the record of inAX tasks made for follow-ups        inax-create-ledger.json
  - the on-disk copies of meetings and their minutes    meetings-copy.json, work-text-kept/
It keeps the inAX sign-in (~/.orca/inax-api-token.enc, outside the profile), settings, projects and every
other workspace.`

// Must match DEMO_RESET_REQUEST_FILE in src/main/ipc/inax.ts.
const REQUEST_FILE = 'poc-demo-reset.request'
const STORAGE_KEYS = [
  'orca.poc.meetings.v2',
  'orca.poc.home-board.v3',
  'orca.poc.home-item-numbers.v1'
]
// Main's own files: gone before the start, so no copy of a meeting is read back over the cleared window state.
const MAIN_FILES = ['inax-create-ledger.json', 'meetings-copy.json', 'work-text-kept']
const DEMO_FOLDERS = ['inax-tasks', 'orca-sample-tasks', 'orca-meetings']

const arg = process.argv.slice(2).find((value) => value !== '--')
if (arg === '-h' || arg === '--help') {
  console.log(USAGE)
  process.exit(0)
}
const given = arg ?? process.env.ORCA_FRESH_PROFILE_DIR
if (!given) {
  console.error(`No profile dir.\n${USAGE}`)
  process.exit(1)
}
const profileDir = path.resolve(given)
if (!existsSync(path.join(profileDir, 'orca-profile-index.json'))) {
  console.error(`${profileDir} is not an Orca profile (no orca-profile-index.json).`)
  process.exit(1)
}

// Chromium's lock is a symlink `<host>-<pid>` while the app runs.
function runningPid() {
  try {
    const pid = Number(readlinkSync(path.join(profileDir, 'SingletonLock')).split('-').pop())
    process.kill(pid, 0)
    return pid
  } catch {
    return null
  }
}
const pid = runningPid()
if (pid) {
  console.error(`The app is running on this profile (pid ${pid}). Quit it, then run again.`)
  process.exit(1)
}

function readDomain(db, domain) {
  const row = db.prepare('SELECT payload FROM profile_state_documents WHERE domain = ?').get(domain)
  return row ? JSON.parse(row.payload) : null
}

const { activeProfileId } = JSON.parse(
  readFileSync(path.join(profileDir, 'orca-profile-index.json'), 'utf8')
)
const dbPath = path.join(profileDir, 'profiles', activeProfileId, 'profile-state.db')
let workDir = null
let workspaces = []
if (existsSync(dbPath)) {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  workDir = readDomain(db, 'settings')?.workspaceDir ?? null
  workspaces = readDomain(db, 'folderWorkspaces') ?? []
  db.close()
}

console.log(`Profile: ${profileDir}`)
console.log('The next start removes:')
const leveldb = path.join(profileDir, 'Local Storage', 'leveldb')
const storageFiles = existsSync(leveldb)
  ? readdirSync(leveldb).map((name) => readFileSync(path.join(leveldb, name)))
  : []
for (const key of STORAGE_KEYS) {
  const present = storageFiles.some((file) => file.includes(Buffer.from(key, 'latin1')))
  console.log(`  localStorage ${key}${present ? '' : ' (not found)'}`)
}
if (workDir) {
  const roots = DEMO_FOLDERS.map((name) => path.join(workDir, name))
  for (const workspace of workspaces) {
    if (
      !workspace.connectionId &&
      roots.some((root) => workspace.folderPath?.startsWith(root + path.sep))
    ) {
      console.log(`  workspace ${workspace.name ?? workspace.id}: ${workspace.folderPath}`)
    }
  }
  for (const root of roots.filter((root) => existsSync(root))) {
    console.log(`  folder (to the Trash) ${root}: ${readdirSync(root).join(', ') || 'empty'}`)
  }
} else {
  console.log('  (no work folder location set: no task folders)')
}

for (const name of MAIN_FILES) {
  const target = path.join(profileDir, name)
  if (existsSync(target)) {
    rmSync(target, { recursive: true, force: true })
    console.log(`Removed ${name}`)
  }
}

writeFileSync(
  path.join(profileDir, REQUEST_FILE),
  `${JSON.stringify({ requestedAt: new Date().toISOString() })}\n`
)
console.log(
  `Kept: inAX sign-in, settings, projects, other workspaces. Wrote ${REQUEST_FILE}; start the app now.`
)
