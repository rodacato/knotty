import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { missing, PRESETS, type LLMConfiguration } from '../../ports/Preferences'
import { useServices } from '../services'
import { useStore } from '../store'

/** Connected means a real provider that has everything it needs to answer. */
export const expertConnected = (config: LLMConfiguration): boolean => config.active !== 'simulated' && missing(config) === null

/** Live LLM configuration from `Preferences`, re-rendering on save, unlock or forget. */
export function useLLMConfig(): LLMConfiguration {
  const { preferences } = useServices()
  const subscribe = useCallback((cb: () => void) => preferences.subscribe(cb), [preferences])
  const snapshot = () => preferences.load()
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

/** Derives expert availability from the active configuration and whether Simulated was chosen in this session. */
export function expertStatus(config: LLMConfiguration, simulatedChosen: boolean): { connected: boolean; available: boolean; provider: string | null } {
  const connected = expertConnected(config)
  const available = connected || (config.active === 'simulated' && simulatedChosen)
  const provider = connected ? PRESETS[config.active].label : null
  return { connected, available, provider }
}

/** `available` adds the simulated expert when active and chosen in this session: there is someone to ask. `provider` names the connected one. */
export function useExpertStatus(): { connected: boolean; available: boolean; provider: string | null } {
  const simulatedChosen = useStore((s) => s.simulatedChosen)
  const config = useLLMConfig()
  const { connected, available, provider } = expertStatus(config, simulatedChosen)
  return useMemo(() => ({ connected, available, provider }), [connected, available, provider])
}
