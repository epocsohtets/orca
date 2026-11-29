import { createEncryptedApiKeyFileStore } from '../credentials/encrypted-api-key-file-store'

// The personal API token, sealed with Electron safeStorage the way Orca keeps other provider keys.
const store = createEncryptedApiKeyFileStore({
  fileName: 'inax-api-token.enc',
  envelopePrefix: 'orca-inax-api-token:v1:',
  providerLabel: 'inAX',
  logScope: 'inax'
})

export const saveInaxToken = store.save
export const readInaxToken = store.read
export const clearInaxToken = store.clear
