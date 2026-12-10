import type { PieceEdit, PieceEditResult, WorkshopResult } from '../../application/useCases'
import type { Notice } from '../../application/notices'
import type { Fix } from '../../domain/editing/fixes/fixes'
import type { TrayItem } from '../../domain/session/tray/tray'
import type { Base, Example } from '../../domain/furniture/examples'
import type { FurniturePlan } from '../../domain/furniture/modules/plan'
import type { SavingSearch } from '../../domain/furniture/saving/saving'
import { applySettings } from '../../domain/materials/catalog'
import type { Axis, Wall } from '../../domain/design/schema'
import type { FinishId } from '../../domain/materials/finishes'
import type { EdgeProfileId } from '../../domain/materials/edgeProfiles'
import type { ChoosableJoint, JointGroupId } from '../../domain/editing/joints/choice'
import type { Edge } from '../../domain/design/schema'
import type { DesignKind } from '../../domain/design/kind'
import { questionAnswerKey, type DesignState } from '../../domain/session/state'
import { browsingFrom } from '../capture/address'
import { ANY, type CatalogQuery } from '../capture/catalog'
import type { Services } from '../services'
import { invalidateReviewIfStale } from './expert'
import { opened, resetForNewDesign } from './reset'
import { moveTo, shownDesign, transition } from './scene'
import type { Get, Set, Slice, Store } from './types'

// The open design and the commands that change it without asking the expert.

export type Phase = 'home' | 'capture' | 'analyzing' | 'studio'

export interface SessionSlice {
  services: Services | null
  state: DesignState | null
  phase: Phase
  /** The base being adjusted before the Studio; a step of the home screen, never saved. */
  adjusting: Base | null
  /** What the home screen is filtered by; it outlives opening a base, so coming back lands on the same list. */
  browsing: CatalogQuery
  /** The sheet to take away is shown in place of the Studio. */
  takeAway: boolean
  /** The page to review and confirm what to buy is shown in place of the Studio (UI-90). */
  checkout: boolean

  start(services: Services): void
  newDesign(): void
  startCapture(): void
  browse(change: Partial<CatalogQuery>): void
  adjustBase(base: Base): void
  closeAdjust(): void
  openTakeAway(open: boolean): void
  openCheckout(open: boolean): void
  /** Leaves the capture or a base being adjusted for the home with the bases. */
  goHome(): void
  /** Returns from the catalog without opening another example or clearing the saved design. */
  resumeDesign(): void
  /** One of the home screen's examples, a ready design or a plan. */
  fromExample(example: Example): void
  /** Another piece of furniture takes the place of whatever is open, which is lost: the spotlight asks first when that costs something. */
  swapTo(example: Example): void
  /** A design that is already whole takes the place of whatever is open, which is lost, and is saved as the open one; the caller asks first when that costs something. */
  openDesign(state: DesignState): void
  /** Keeps the open design in one of the person's places, under a name. */
  saveToPlace(place: number, name: string): Promise<boolean>
  renamePlace(place: number, name: string): Promise<boolean>
  removePlace(place: number): Promise<boolean>
  /** A design the person kept takes the place of whatever is open; the caller asks first when that costs something. */
  openPlace(place: number): Promise<boolean>
  applyProposal(): void
  /** The proposal with the solution Knotty builds for its critical findings, as one version; nothing when there is none. */
  applyProposalWithFix(): void
  /** An option answered from the chat: Knotty builds it when it can, otherwise it goes to the expert. */
  chooseOption(messageId: string, question: number, option: string): Promise<void>
  discardProposal(): void
  backToVersion(n: number): void
  confirmPiece(id: string): void
  addNote(text: string): void
  removeNote(id: string): void
  removeDecision(topic: string): void
  /** Rebuilds the design from an edited plan; the result says why when it cannot be built. */
  applyPlan(plan: FurniturePlan): { ok: true; notes: string[] } | { ok: false; message: string }
  /** Locks or frees a field of the plan for «Ahorrar material». */
  lockField(key: string, locked: boolean): void
  /** The ways to use fewer sheets on this plan, with the cutting settings of Materiales; null without a design. */
  findSavings(plan: FurniturePlan): SavingSearch | null
  applyFix(fix: Fix): void
  /** Several solutions as one version; all or none, and the result says why when they do not fit together. */
  applyFixes(fixes: Fix[]): { ok: true } | { ok: false; message: string }
  /** Puts an item in the tray, replaces the one from the same origin, or takes it out. */
  toggleTray(item: TrayItem): void
  choosePurchaseReview(id: string, choice: 'keep' | 'risk' | 'requested' | null): void
  acceptNotice(notice: Notice): void
  reopenNotice(notice: Notice): void
  /** Sets an expert's question aside, or brings it back; it is not answered either way. */
  dismissQuestion(notice: Notice): void
  reopenQuestion(notice: Notice): void
  restoreFromVersion(n: number, ids: string[]): { ok: true } | { ok: false; message: string }
  undoChange(n: number): { ok: true } | { ok: false; message: string }
  /** One change back, and forward again after going back. */
  undo(): { ok: true } | { ok: false; message: string }
  redo(): { ok: true } | { ok: false; message: string }
  /** A hand edit on one piece; when it cannot hold, the result says why and what could. */
  editPiece(id: string, edit: PieceEdit): PieceEditResult
  resizeFurniture(axis: Axis, value: number): PieceEditResult
  /** The finish picked in Materiales, as a version of its own. */
  chooseFinish(finish: FinishId): void
  /** The wall an anchored piece goes on, said in Materiales, as a version of its own. */
  chooseWall(wall: Wall): void
  /** How a group of joints is made, as a version of its own; refused when the boards are too thin for it. */
  chooseJoint(group: JointGroupId, type: ChoosableJoint): WorkshopResult
  /** The profile of some edges of a piece; null leaves them straight. */
  chooseEdgeProfiles(pieceId: string, edges: Edge[], profile: EdgeProfileId | null): WorkshopResult
  /** What the furniture is; `redo` when it is another module's and has to be designed again. */
  chooseKind(kind: DesignKind): { ok: true } | { ok: false; redo: true } | { ok: false; message: string }
}

const NO_DESIGN = 'No hay un diseño abierto.'

/** Runs a command on the open design; before `start` or without a design it does nothing, or answers `closed`. */
function withSession(get: Get, command: (services: Services, state: DesignState) => void): void
function withSession<R>(get: Get, command: (services: Services, state: DesignState) => R, closed: R): R
function withSession<R>(get: Get, command: (services: Services, state: DesignState) => R, closed?: R) {
  const { services, state } = get()
  return services && state ? command(services, state) : closed
}

const CLOSED = { ok: false as const, message: NO_DESIGN }
const NO_EDIT = { ...CLOSED, alternatives: [] }

/** Commits a state patch and invalidates any in-flight purchase review whose signature no longer matches. */
function commitState(set: Set, get: Get, patch: Partial<Store> | ((s: Store) => Partial<Store>)) {
  set(patch)
  invalidateReviewIfStale(set, get)
}

/** Replaces the session, animates the scene change, and invalidates any stale in-flight purchase review. */
function transitionTo(set: Set, get: Get, services: Services, before: DesignState, after: DesignState, also: Partial<Store> = {}) {
  moveTo(set, services, before, after, also)
  invalidateReviewIfStale(set, get)
}

/** A command that may make a version: when it does, the scene moves to it. The result goes back as the use case gave it. */
function versioned<R extends { ok: true; state: DesignState } | { ok: false }, C = typeof CLOSED>(set: Set, get: Get, command: (services: Services, state: DesignState) => R, closed: C = CLOSED as C, also: Partial<Store> = {}): R | C {
  return withSession<R | C>(
    get,
    (services, state) => {
      const r = command(services, state)
      if (r.ok && r.state !== state) transitionTo(set, get, services, state, r.state, { viewedVersion: null, ...also })
      return r
    },
    closed,
  )
}

/** The expert stops working on the design that is leaving: its answer in progress and its review. */
function stopExpert(get: Get) {
  get().controller?.abort()
  get().cancelReview()
}

export const createSession: Slice<SessionSlice> = (set, get) => ({
  services: null,
  state: null,
  phase: 'home',
  adjusting: null,
  browsing: ANY,
  takeAway: false,
  checkout: false,

  start(services) {
    get().cancelReview()
    const state = services.useCases.load()
    set({ services, state, phase: state ? 'studio' : 'home', browsing: typeof location === 'undefined' ? ANY : browsingFrom(location.search), debugVisible: services.debug.visible(), reveal: state ? 1 : 0, vault: services.preferences.vaultState(), catalogSettings: services.materials.settings() })
  },

  newDesign() {
    stopExpert(get)
    get().services?.useCases.newDesign()
    set({ ...resetForNewDesign(), state: null, phase: 'home' })
  },

  browse: (change) => set((s) => ({ browsing: { ...s.browsing, ...change } })),

  adjustBase: (base) => set({ adjusting: base }),

  closeAdjust: () => set({ adjusting: null }),

  openTakeAway: (takeAway) => set({ takeAway }),

  openCheckout: (checkout) => set({ checkout }),

  startCapture: () => set({ phase: 'capture', adjusting: null, reconstructionError: null, draft: null }),

  goHome: () => set({ phase: 'home', adjusting: null, reconstructionError: null, draft: null }),

  resumeDesign: () => { if (get().state) set({ phase: 'studio', adjusting: null, takeAway: false, checkout: false }) },

  swapTo: (example) => get().fromExample(example),

  openDesign(state) {
    const { services } = get()
    if (!services) return
    stopExpert(get)
    services.useCases.keep(state)
    services.library.detach()
    set((s) => opened(s, state))
  },

  async saveToPlace(place, name) {
    const { services } = get()
    if (!services) return false
    return services.library.saveTo(place, name)
  },
  async renamePlace(place, name) {
    const { services } = get()
    if (!services) return false
    return services.library.rename(place, name)
  },
  async removePlace(place) {
    const { services } = get()
    if (!services) return false
    return services.library.remove(place)
  },

  async openPlace(place) {
    const { services } = get()
    if (!services) return false
    const state = await services.library.open(place)
    if (!state) return false
    stopExpert(get)
    set((s) => ({ ...opened(s, state), libraryOpen: false }))
    return true
  },

  fromExample(example) {
    const { services } = get()
    if (!services) return
    stopExpert(get)
    const state = services.useCases.openExample(example)
    services.library.detach()
    set((s) => opened(s, state))
  },

  toggleTray: (item) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.toggleTray(state, item) })),

  applyProposal: () => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.applyProposal(state), viewedVersion: null })),
  applyProposalWithFix: () =>
    withSession(get, (services, state) => {
      const fixed = services.useCases.applyProposalWithFix(state)
      if (fixed) transitionTo(set, get, services, state, fixed, { preview: null, viewedVersion: null })
    }),

  chooseOption(messageId, question, option) {
    const { services, state, thinking } = get()
    if (!services || !state || thinking) return Promise.resolve()
    const fixed = services.useCases.answerWithFix(state, messageId, question, option)
    if (!fixed) return get().adjust(option, `${messageId}#${questionAnswerKey(question)}`)
    transitionTo(set, get, services, state, fixed, { preview: null, viewedVersion: null })
    return Promise.resolve()
  },

  discardProposal: () => withSession(get, (services, state) => transitionTo(set, get, services, state, services.useCases.discardProposal(state))),

  backToVersion: (n) =>
    withSession(get, (services, state) => {
      const { viewedVersion } = get()
      const fresh = services.useCases.backToVersion(state, n)
      const before = viewedVersion !== null ? (state.versions.find((v) => v.n === viewedVersion)?.design ?? shownDesign(state)) : shownDesign(state)
      commitState(set, get, (s) => ({ state: fresh, viewedVersion: null, changes: transition(before, shownDesign(fresh), services.catalog, s.changes.nonce + 1) }))
    }),

  confirmPiece: (id) => withSession(get, (services, state) => transitionTo(set, get, services, state, services.useCases.confirmPiece(state, id))),
  chooseWall: (wall) => withSession(get, (services, state) => transitionTo(set, get, services, state, services.useCases.chooseWall(state, wall))),
  chooseFinish: (finish) => withSession(get, (services, state) => transitionTo(set, get, services, state, services.useCases.chooseFinish(state, finish))),
  chooseJoint: (group, type) => versioned(set, get, (services, state) => services.useCases.chooseJoint(state, group, type)),
  chooseEdgeProfiles: (pieceId, edges, profile) => versioned(set, get, (services, state) => services.useCases.chooseEdgeProfiles(state, pieceId, edges, profile)),
  chooseKind: (kind) => versioned(set, get, (services, state) => services.useCases.chooseKind(state, kind)),
  addNote: (text) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.addRequirement(state, text) })),
  removeNote: (id) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.removeRequirement(state, id) })),
  removeDecision: (topic) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.removeDecision(state, topic) })),
  applyFix: (fix) => withSession(get, (services, state) => transitionTo(set, get, services, state, services.useCases.applyFix(state, fix), { preview: null, viewedVersion: null })),
  applyFixes: (fixes) => versioned(set, get, (services, state) => services.useCases.applyFixes(state, fixes), CLOSED, { preview: null }),
  choosePurchaseReview: (id, choice) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.choosePurchaseReview(state, applySettings(services.catalog, get().catalogSettings), id, choice) })),
  acceptNotice: (notice) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.acceptNotice(state, notice.findings, notice.title) })),
  reopenNotice: (notice) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.reopenNotice(state, notice.findings) })),
  dismissQuestion: (notice) => withSession(get, (services, state) => notice.question && commitState(set, get, { state: services.useCases.dismissQuestion(state, notice.question.messageId, notice.question.index) })),
  reopenQuestion: (notice) => withSession(get, (services, state) => notice.question && commitState(set, get, { state: services.useCases.reopenQuestion(state, notice.question.messageId, notice.question.index) })),

  restoreFromVersion: (n, ids) => versioned(set, get, (services, state) => services.useCases.restoreFromVersion(state, n, ids)),
  undoChange: (n) => versioned(set, get, (services, state) => services.useCases.undoChange(state, n)),
  undo: () => versioned(set, get, (services, state) => services.useCases.undo(state)),
  redo: () => versioned(set, get, (services, state) => services.useCases.redo(state)),
  editPiece: (id, edit) => versioned(set, get, (services, state) => services.useCases.editPiece(state, id, edit), NO_EDIT),
  resizeFurniture: (axis, value) => versioned(set, get, (services, state) => services.useCases.resizeFurniture(state, axis, value), NO_EDIT),
  applyPlan: (plan) => versioned(set, get, (services, state) => services.useCases.applyPlan(state, plan)),

  lockField: (key, locked) => withSession(get, (services, state) => commitState(set, get, { state: services.useCases.lockField(state, key, locked) })),

  findSavings: (plan) => withSession(get, (services, state) => services.useCases.findSavings(state, plan, applySettings(services.catalog, get().catalogSettings)), null),
})
