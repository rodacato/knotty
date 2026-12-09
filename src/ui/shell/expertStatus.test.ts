import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPreferences, INITIAL_CONFIGURATION } from '../../adapters/llm/common/configuration'
import { createVault } from '../../adapters/llm/common/vault'
import type { LLMConfiguration } from '../../ports/Preferences'
import { ServicesContext } from '../services'
import { useStore } from '../store'
import { testServices } from '../store/services.test-util'
import { ModelSwitch } from '../lab/ModelSwitch'
import { expertConnected, expertStatus, useExpertStatus, useLLMConfig } from './expertStatus'

const connection = { model: '', apiKey: '', host: '' }
const config = (active: LLMConfiguration['active'], patch: Partial<typeof connection> = {}): LLMConfiguration => ({
  active,
  keyStorage: 'memory',
  connections: {
    anthropic: { ...connection, ...(active === 'anthropic' ? patch : {}) },
    openai: { ...connection, ...(active === 'openai' ? patch : {}) },
    shellm: { ...connection, host: 'http://localhost:1234', ...(active === 'shellm' ? patch : {}) },
  },
})

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k), clear: () => data.clear(), key: () => null, length: 0 }
}

describe('expertConnected', () => {
  it('is false for the simulated expert', () => {
    expect(expertConnected(config('simulated'))).toBe(false)
  })
  it('is false while the provider lacks its key or model', () => {
    expect(expertConnected(config('anthropic', { model: 'm' }))).toBe(false)
    expect(expertConnected(config('anthropic', { apiKey: 'k' }))).toBe(false)
  })
  it('is true once the provider has all it needs', () => {
    expect(expertConnected(config('anthropic', { apiKey: 'k', model: 'm', host: 'x' }))).toBe(true)
  })
})

describe('expertStatus', () => {
  it('marks simulated available only when active and explicitly chosen', () => {
    expect(expertStatus(config('simulated'), false)).toEqual({ connected: false, available: false, provider: null })
    expect(expertStatus(config('simulated'), true)).toEqual({ connected: false, available: true, provider: null })
  })

  it('does not report an unconfigured real provider as available even if simulated was chosen earlier', () => {
    expect(expertStatus(config('anthropic', { model: 'claude-opus-5' }), true)).toEqual({
      connected: false,
      available: false,
      provider: null,
    })
  })

  it('reports a configured real provider as connected and available with its label', () => {
    expect(expertStatus(config('anthropic', { apiKey: 'sk-ant-test', model: 'claude-opus-5', host: 'https://api.anthropic.com' }), false)).toEqual({
      connected: true,
      available: true,
      provider: 'Claude',
    })
  })
})

describe('reactive expert status and ModelSwitch', () => {
  const initial = useStore.getState()
  beforeEach(() => useStore.setState(initial, true))

  it('reads live preferences in useLLMConfig, useExpertStatus and ModelSwitch, including switchToSimulated', async () => {
    const local = memoryStorage()
    const tab = memoryStorage()
    const preferences = createPreferences(local, tab, createVault(local, 1000))
    const { services } = testServices()
    const wired = { ...services, preferences }
    useStore.getState().start(wired)

    function Probe() {
      const current = useLLMConfig()
      const status = useExpertStatus()
      return h('div', null, `${current.active}|${status.connected}|${status.available}|${status.provider ?? 'none'}`)
    }
    const renderProbe = () => renderToStaticMarkup(h(ServicesContext.Provider, { value: wired }, h(Probe)))
    const renderSwitch = () => renderToStaticMarkup(h(ServicesContext.Provider, { value: wired }, h(ModelSwitch)))

    expect(renderProbe()).toContain('simulated|false|false|none')
    expect(renderSwitch()).toContain('Simulado')

    await preferences.save({
      ...INITIAL_CONFIGURATION,
      active: 'anthropic',
      connections: {
        ...INITIAL_CONFIGURATION.connections,
        anthropic: { model: 'claude-opus-5', host: 'https://api.anthropic.com', apiKey: 'sk-ant-test' },
      },
    })
    expect(renderProbe()).toContain('anthropic|true|true|Claude')
    expect(renderSwitch()).toContain('Claude · claude-opus-5')

    useStore.getState().switchToSimulated()
    await Promise.resolve()
    expect(useStore.getState().simulatedChosen).toBe(true)
    expect(preferences.load().active).toBe('simulated')
    // Note: in SSR (renderToStaticMarkup), Zustand reads initial store state (`simulatedChosen: false`), while `useLLMConfig` reads live preferences.
    expect(renderProbe()).toContain('simulated|false|false|none')
    expect(renderSwitch()).toContain('Simulado')
  })
})
