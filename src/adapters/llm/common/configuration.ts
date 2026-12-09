import type { LLMConfiguration, VaultState, Preferences, RealProvider, Provider, KeyStorage } from '../../../ports/Preferences'
import { MIN_PASSPHRASE } from '../../../ports/Preferences'
import { anthropicModels } from '../anthropic'
import { compatibleModels } from '../compatibleOpenAI'
import { createVault, type Keyring } from './vault'
import { KEYS, readStored, removeStored } from '../../storedKey'

// Taken from ai-town: the configuration is saved without keys; keys live in memory, in the tab or encrypted with a passphrase.

const PROVIDERS: RealProvider[] = ['anthropic', 'openai', 'shellm']
const [STORAGE_KEY, OLDER_KEY] = KEYS.expert
const [TAB_KEY, OLDER_TAB_KEY] = KEYS.tabKeys

export const INITIAL_CONFIGURATION: LLMConfiguration = {
  active: 'simulated',
  connections: {
    anthropic: { model: 'claude-opus-5', apiKey: '', host: 'https://api.anthropic.com' },
    openai: { model: '', apiKey: '', host: 'https://api.openai.com' },
    shellm: { model: 'claude', apiKey: '', host: 'http://127.0.0.1:6100' },
  },
  keyStorage: 'memory',
}

const keyring = (c: LLMConfiguration): Keyring => Object.fromEntries(PROVIDERS.filter((p) => c.connections[p].apiKey).map((p) => [p, c.connections[p].apiKey]))
const withKeys = (c: LLMConfiguration, keys: Keyring): LLMConfiguration => ({
  ...c,
  connections: Object.fromEntries(PROVIDERS.map((p) => [p, { ...c.connections[p], apiKey: keys[p] ?? c.connections[p].apiKey }])) as LLMConfiguration['connections'],
})
const stripKeys = (c: LLMConfiguration): LLMConfiguration => ({
  ...c,
  connections: Object.fromEntries(PROVIDERS.map((p) => [p, { ...c.connections[p], apiKey: '' }])) as LLMConfiguration['connections'],
})

/** How older versions saved it: fields in Spanish, and before that a `recordarEnPestana` flag. */
interface SavedV1 {
  activo?: string
  guardado?: string
  recordarEnPestana?: boolean
  conexiones?: Partial<Record<RealProvider, { modelo?: string; host?: string }>>
}
const OLD_PROVIDER: Record<string, Provider> = { simulado: 'simulated' }
const OLD_STORAGE: Record<string, KeyStorage> = { memoria: 'memory', pestana: 'tab', cifrada: 'encrypted' }

function read(storage: Storage, tab: Storage): LLMConfiguration {
  try {
    const saved = JSON.parse(readStored(storage, STORAGE_KEY, OLDER_KEY) ?? 'null') as (Partial<LLMConfiguration> & SavedV1) | null
    const keys = JSON.parse(readStored(tab, TAB_KEY, OLDER_TAB_KEY) ?? '{}') as Keyring
    const active = saved?.active ?? (saved?.activo ? (OLD_PROVIDER[saved.activo] ?? (saved.activo as Provider)) : INITIAL_CONFIGURATION.active)
    const keyStorage = saved?.keyStorage ?? (saved?.guardado ? OLD_STORAGE[saved.guardado] : undefined) ?? (saved?.recordarEnPestana ? 'tab' : 'memory')
    const connection = (p: RealProvider) => {
      const now = saved?.connections?.[p]
      const old = saved?.conexiones?.[p]
      return { ...INITIAL_CONFIGURATION.connections[p], ...(old?.host ? { host: old.host } : {}), ...(old?.modelo !== undefined ? { model: old.modelo } : {}), ...now, apiKey: '' }
    }
    const base: LLMConfiguration = {
      active: PROVIDERS.includes(active as RealProvider) || active === 'simulated' ? active : INITIAL_CONFIGURATION.active,
      keyStorage,
      connections: Object.fromEntries(PROVIDERS.map((p) => [p, connection(p)])) as LLMConfiguration['connections'],
    }
    return withKeys(base, keys)
  } catch {
    return INITIAL_CONFIGURATION
  }
}

export function createPreferences(storage: Storage = localStorage, tab: Storage = sessionStorage, vault = createVault(storage)): Preferences {
  let current = read(storage, tab)
  /** The passphrase of an open vault, only in this tab's memory, to encrypt every change again without asking. */
  let passphrase: string | null = null
  let generation = 0
  let forgottenAt = 0
  if (vault.exists()) current = { ...current, keyStorage: 'encrypted' }

  const listeners = new Set<() => void>()
  const notify = () => {
    for (const fn of listeners) {
      try {
        fn()
      } catch {
        /* isolate listener error */
      }
    }
  }
  const state = (): VaultState => (!vault.exists() ? 'none' : passphrase === null ? 'locked' : 'open')

  return {
    load: () => current,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    vaultState: state,
    async save(c, newPassphrase) {
      let nextPassphrase = passphrase
      if (c.keyStorage === 'encrypted' && state() === 'none') {
        if (!newPassphrase || newPassphrase.length < MIN_PASSPHRASE) throw new Error(`La frase necesita al menos ${MIN_PASSPHRASE} caracteres.`)
        nextPassphrase = newPassphrase
      }
      const gen = ++generation
      if (c.keyStorage !== 'encrypted' && state() === 'open') {
        vault.forget()
        nextPassphrase = null
      }
      // With the vault locked it is not sealed again: the keys it keeps would be lost.
      if (c.keyStorage === 'encrypted' && nextPassphrase !== null) {
        await vault.seal(keyring(c), nextPassphrase)
        if (generation !== gen) {
          if (forgottenAt > gen) vault.forget()
          return
        }
      }
      passphrase = nextPassphrase
      current = c
      const withoutKeys = stripKeys(c)
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(withoutKeys))
      } catch {
        /* no storage (private window): the configuration lasts the session */
      }
      try {
        if (c.keyStorage === 'tab') tab.setItem(TAB_KEY, JSON.stringify(keyring(c)))
        else removeStored(tab, TAB_KEY, OLDER_TAB_KEY)
      } catch {
        /* no session storage: keys stay only in memory */
      }
      notify()
    },
    async unlock(attempt) {
      const gen = ++generation
      const keys = await vault.open(attempt)
      if (generation !== gen) return
      passphrase = attempt
      current = withKeys({ ...current, keyStorage: 'encrypted' }, keys)
      notify()
    },
    forgetKeys() {
      const gen = ++generation
      forgottenAt = gen
      passphrase = null
      vault.forget()
      try {
        removeStored(tab, TAB_KEY, OLDER_TAB_KEY)
      } catch {
        /* no session storage */
      }
      const cleared = stripKeys({ ...current, keyStorage: 'memory' })
      current = cleared
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(cleared))
      } catch {
        /* no storage (private window): the configuration lasts the session */
      }
      notify()
    },
    listModels: (provider, connection) => (provider === 'anthropic' ? anthropicModels(connection.apiKey) : compatibleModels(connection, provider === 'openai')),
  }
}
