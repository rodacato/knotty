import type { VaultState } from '../../ports/Preferences'
import { NO_SETTINGS, type CatalogSettings } from '../../domain/materials/catalog'
import type { Asking } from '../spotlight/swap'
import { invalidateReviewIfStale } from './expert'
import type { Slice } from './types'

// The settings panel, the key vault and the person's catalog settings.

export interface SettingsSlice {
  settingsOpen: boolean
  /** The "Conecta tu experto" step. */
  connectOpen: boolean
  /** The simulated expert was chosen on purpose, so the capture form works with it. */
  simulatedChosen: boolean
  vault: VaultState
  /** The keys notice on arrival was already handled or postponed. */
  gateClosed: boolean
  /** The person's prices and cutting settings over the catalog. */
  catalogSettings: CatalogSettings
  /** The furniture finder that opens over any screen. */
  spotlightOpen: boolean
  /** What the spotlight opens asking about: a link that would cost something to open. */
  spotlightAsk: Asking | null
  /** «Mis muebles», over any screen. */
  libraryOpen: boolean
  /** The debug tools are shown: the Konami code, Ctrl+Shift+D or the settings switch. */
  debugVisible: boolean

  setDebugVisible(visible: boolean): void
  openSettings(open: boolean): void
  openSpotlight(open: boolean, ask?: Asking): void
  openLibrary(open: boolean): void
  openConnect(open: boolean): void
  unlock(passphrase: string): Promise<void>
  forgetKeys(): void
  /** Marks that the person deliberately chose the simulated expert without triggering a second save. */
  markSimulatedChosen(): void
  switchToSimulated(): void
  closeGate(): void
  /** After saving settings, the vault may have changed. */
  refreshVault(): void
  saveCatalogSettings(a: CatalogSettings): void
}

export const createSettings: Slice<SettingsSlice> = (set, get) => ({
  settingsOpen: false,
  connectOpen: false,
  simulatedChosen: false,
  vault: 'none',
  gateClosed: false,
  catalogSettings: NO_SETTINGS,
  spotlightOpen: false,
  spotlightAsk: null,
  libraryOpen: false,
  debugVisible: false,

  setDebugVisible: (debugVisible) => {
    get().services?.debug.setVisible(debugVisible)
    set({ debugVisible })
  },
  openSettings: (settingsOpen) => set({ settingsOpen }),
  openSpotlight: (spotlightOpen, ask) => set({ spotlightOpen, spotlightAsk: ask ?? null }),
  openLibrary: (libraryOpen) => set({ libraryOpen }),
  openConnect: (connectOpen) => set({ connectOpen }),

  async unlock(passphrase) {
    const { services } = get()
    if (!services) return
    await services.preferences.unlock(passphrase)
    set({ vault: services.preferences.vaultState() })
  },

  forgetKeys() {
    const { services } = get()
    if (!services) return
    services.preferences.forgetKeys()
    set({ vault: services.preferences.vaultState() })
  },

  markSimulatedChosen: () => set({ gateClosed: true, simulatedChosen: true }),

  switchToSimulated() {
    const { services, markSimulatedChosen } = get()
    if (!services) return
    void services.preferences.save({ ...services.preferences.load(), active: 'simulated' }).catch(() => {})
    markSimulatedChosen()
  },

  closeGate: () => set({ gateClosed: true }),

  refreshVault() {
    const { services } = get()
    if (services) set({ vault: services.preferences.vaultState() })
  },

  saveCatalogSettings(catalogSettings) {
    get().services?.materials.saveSettings(catalogSettings)
    set({ catalogSettings })
    invalidateReviewIfStale(set, get)
  },
})
