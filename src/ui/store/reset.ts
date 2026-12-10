import type { DesignState } from '../../domain/session/state'
import type { ExpertSlice } from './expert'
import type { NavigationSlice } from './navigation'
import type { PlanDraftSlice } from './planDraft'
import type { SceneSlice } from './scene'
import type { SessionSlice } from './session'
import type { Store } from './types'

// Shared per-design reset helpers; type-only imports keep the slice dependency graph acyclic.

/** Per-design session state cleared when opening or starting a new design; keeps `services` and `browsing`. */
export const resetSessionForNewDesign = (): Partial<SessionSlice> => ({
  adjusting: null,
  takeAway: false,
  checkout: false,
})

/** Per-design scene state cleared when opening or starting a new design; keeps `dimensions`, `changes`, `reveal`, and `view`. */
export const resetSceneForNewDesign = (): Partial<SceneSlice> => ({
  viewedVersion: null,
  selection: null,
  focus: null,
  hidden: [],
  flagged: [],
  preview: null,
  mode: 'closed',
  editing: null,
  beforeEditing: null,
  leaving: false,
  showProposal: true,
})

/** Per-design plan draft state cleared when opening or starting a new design. */
export const resetPlanDraftForNewDesign = (): Partial<PlanDraftSlice> => ({
  planDraft: null,
  cell: null,
  part: null,
})

/** Per-design expert state cleared when opening or starting a new design. */
export const resetExpertForNewDesign = (): Partial<ExpertSlice> => ({
  stage: null,
  stageLog: [],
  waitStartedAt: 0,
  thinking: false,
  reconstructionError: null,
  failedTrace: [],
  draft: null,
  controller: null,
  reviewing: null,
  reviewProgress: null,
  reviewNotice: null,
  verdictError: null,
})

/** Per-design navigation state cleared when opening or starting a new design; keeps `roomOpen`. */
export const resetNavigationForNewDesign = (): Partial<NavigationSlice> => ({
  studioTab: 'chat',
  studioOverlay: null,
})

/** Composes every slice's per-design reset so nothing from one design carries into another. */
export const resetForNewDesign = (): Partial<Store> => ({
  ...resetSessionForNewDesign(),
  ...resetSceneForNewDesign(),
  ...resetPlanDraftForNewDesign(),
  ...resetExpertForNewDesign(),
  ...resetNavigationForNewDesign(),
})

/** A design opens in the Studio: it appears from scratch, seen from the front three-quarter view. */
export const opened = (s: Store, state: DesignState): Partial<Store> => ({
  ...resetForNewDesign(),
  state,
  phase: 'studio',
  reveal: s.reveal + 1,
  view: { name: 'three-quarter', nonce: s.view.nonce + 1 },
})
