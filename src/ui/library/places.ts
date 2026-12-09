import { useCallback, useSyncExternalStore } from 'react'
import type { SavedDesign } from '../../ports/DesignLibrary'
import { useServices } from '../services'

const DAY = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' })

export function savedOn(savedAt: string): string {
  const date = new Date(savedAt)
  return Number.isNaN(date.getTime()) ? '' : DAY.format(date)
}

/** Asks the browser not to clear the saved designs when it runs short of room; some browsers ask the person. */
export function askToPersist() {
  void navigator.storage?.persist?.().catch(() => false)
}

export function useLibraryPlaces(): readonly (SavedDesign | null)[] {
  const { library } = useServices()
  const subscribe = useCallback((cb: () => void) => library.subscribe(cb), [library])
  const snapshot = () => library.places()
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

export function useLibraryCurrent(): { place: number | null; saved: boolean } {
  const { library } = useServices()
  const subscribe = useCallback((cb: () => void) => library.subscribe(cb), [library])
  const snapshot = () => library.current()
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
