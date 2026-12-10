import { recordStage, type StageLine } from '../capture/stageLog'
import { ExpertError, type OnProgress, type Stage } from '../../application/useCases'
import { applySettings } from '../../domain/materials/catalog'
import { trayRequest } from '../../domain/session/tray/tray'
import type { TraceEntry } from '../../domain/session/trace/trace'
import type { Dimensions } from '../../domain/design/schema'
import { KIND_NOUN, type DesignKind } from '../../domain/design/kind'
import { markAnswered, type DesignState, type Message, type Thumbnail } from '../../domain/session/state'
import type { Photo } from '../../ports/LLMProvider'
import { opened } from './reset'
import { moveTo } from './scene'
import type { Get, Set, Slice } from './types'
import { reviewSignature, type ReviewStage } from '../../application/useCases/review'

// Every call to the expert: what it is doing, how to cancel or retry it, and what failed.

export interface CaptureInput {
  measures: Dimensions | null
  photos: Photo[]
  thumbnails: Thumbnail[]
  notes: string
  /** What the person said the furniture is; null lets Knotty tell. */
  kind: DesignKind | null
  /** The room the person has for it, in mm; it goes to the expert as a limit, never as the furniture's measures. */
  space?: Partial<Dimensions> | null
}

export interface ExpertSlice {
  stage: { name: Stage; attempt: number; progress?: { done: number; total: number } } | null
  /** The last steps of the design attempt in progress, for the waiting screen; never saved. */
  stageLog: StageLine[]
  /** When the design attempt in progress began (epoch milliseconds). */
  waitStartedAt: number
  thinking: boolean
  reconstructionError: string | null
  /** What the expert did in a design attempt that failed, for «Ver qué pasó». */
  failedTrace: TraceEntry[]
  /** The last thing sent to be designed, so it is not lost if it fails and can be retried. */
  draft: CaptureInput | null
  controller: AbortController | null
  /** The carpenter is reviewing the purchase; it runs apart from the chat so as not to block it. */
  reviewing: AbortController | null
  reviewProgress: { stage: ReviewStage; startedAt: number; version: number; signature: string } | null
  reviewNotice: string | null
  verdictError: string | null

  reconstruct(input: CaptureInput): Promise<void>
  adjust(request: string, replyTo?: string | null): Promise<void>
  /** The furniture designed again as another module's kind, as a new version. */
  redoAs(kind: DesignKind): Promise<void>
  /** The tray and what was typed, to the expert in one request. */
  sendTray(typed?: string): Promise<void>
  cancel(): void
  review(): Promise<void>
  cancelReview(): void
}

const STALE_REVIEW_NOTICE = 'Cambiaste el diseño o los ajustes de corte. Cancelamos la revisión anterior; revisa de nuevo cuando termines de editar.'

/** Cancels an in-flight purchase review synchronously if the open design or cutting settings changed its signature. */
export function invalidateReviewIfStale(set: Set, get: Get) {
  const { reviewing, reviewProgress, state, services, catalogSettings } = get()
  if (!reviewing || !reviewProgress) return
  if (state && services && reviewProgress.signature === reviewSignature(state, applySettings(services.catalog, catalogSettings))) return
  set({ reviewing: null, reviewProgress: null, verdictError: null, reviewNotice: state ? STALE_REVIEW_NOTICE : null })
  reviewing.abort()
}

/** A request to the expert: the message shows at once, and the answer replaces the state when it arrives. */
async function askExpert(set: Set, get: Get, text: string, replyTo: string | null, call: (signal: AbortSignal, onAdvance: OnProgress) => Promise<DesignState>) {
  const { services, state, thinking } = get()
  if (!services || !state || thinking) return
  const controller = new AbortController()
  const pending: Message = { id: 'pending', author: 'user', text, date: new Date().toISOString(), questions: [], answered: false, version: null, proposal: null, error: false, failure: null, thumbnail: null, answers: [], dismissed: [], suggestions: [], solutions: [], alone: false }
  const optimistic = { ...state, tray: [], chat: [...markAnswered(state.chat, replyTo), pending] }
  set({ thinking: true, controller, stage: { name: 'proposing', attempt: 0 }, state: optimistic })
  const isCurrent = () => get().controller === controller
  const fresh = await call(controller.signal, (name, attempt) => isCurrent() && set({ stage: { name, attempt } }))
  // Another design took the Studio meanwhile: the answer is for one that is gone, and it saved over the one that is open.
  if (!isCurrent()) return services.useCases.keep(get().state)
  moveTo(set, services, state, fresh, { thinking: false, stage: null, controller: null, showProposal: true, viewedVersion: null })
  invalidateReviewIfStale(set, get)
}

export const createExpert: Slice<ExpertSlice> = (set, get) => ({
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

  async reconstruct(input) {
    const { services } = get()
    if (!services) return
    get().cancelReview()
    const controller = new AbortController()
    const first = { name: input.photos.length ? ('reading-photos' as const) : ('designing' as const), attempt: 0 }
    const startedAt = Date.now()
    set({ phase: 'analyzing', controller, stage: first, stageLog: recordStage([], first, startedAt), waitStartedAt: startedAt, reconstructionError: null, draft: input, reviewNotice: null, verdictError: null })
    // A retry orphans the previous request: whatever it answers no longer counts.
    const isCurrent = () => get().controller === controller
    try {
      const state = await services.useCases.reconstruct(input, controller.signal, (name, attempt, progress) => isCurrent() && set((s) => ({ stage: { name, attempt, progress }, stageLog: recordStage(s.stageLog, { name, attempt, progress }, Date.now()) })))
      if (!isCurrent()) return services.useCases.keep(get().state)
      services.library.detach()
      set((s) => opened(s, state))
    } catch (e) {
      if (!isCurrent()) return
      const cancelled = controller.signal.aborted
      set({
        phase: 'capture',
        stage: null,
        controller: null,
        reconstructionError: cancelled ? null : e instanceof Error ? e.message : 'Algo falló al analizar las fotos.',
        failedTrace: e instanceof ExpertError ? e.trace : [],
      })
    }
  },

  adjust(request, replyTo = null) {
    const { services, state } = get()
    if (!services || !state || !request.trim()) return Promise.resolve()
    return askExpert(set, get, request.trim(), replyTo, (signal, onAdvance) => services.useCases.adjust(state, request.trim(), signal, onAdvance, replyTo))
  },

  redoAs(kind) {
    const { services, state } = get()
    if (!services || !state) return Promise.resolve()
    return askExpert(set, get, `Rehazlo como ${KIND_NOUN[kind]}.`, null, (signal, onAdvance) => services.useCases.redoAs(state, kind, signal, onAdvance))
  },

  sendTray(typed = '') {
    const { services, state } = get()
    if (!services || !state || (!state.tray.length && !typed.trim())) return Promise.resolve()
    const { text, answers } = trayRequest(state.tray, typed)
    return askExpert(set, get, text, answers, (signal, onAdvance) => services.useCases.sendTray(state, typed, signal, onAdvance))
  },

  cancel: () => get().controller?.abort(),

  async review() {
    const { services, state, catalogSettings, reviewing } = get()
    if (!services || !state || reviewing || get().thinking) return
    const controller = new AbortController()
    const catalog = applySettings(services.catalog, catalogSettings)
    const signature = reviewSignature(state, catalog)
    const startedAt = Date.now()
    const progress = { startedAt, version: state.current, signature }
    const isCurrent = () => get().reviewing === controller && !controller.signal.aborted
    set({ reviewing: controller, reviewProgress: { ...progress, stage: 'checking' }, reviewNotice: null, verdictError: null })
    try {
      const verdict = await services.useCases.reviewPurchase(state, catalog, controller.signal, (stage) => {
        if (isCurrent()) set({ reviewProgress: { ...progress, stage } })
      })
      if (!isCurrent()) return
      const current = get()
      if (!current.state || signature !== reviewSignature(current.state, applySettings(services.catalog, current.catalogSettings))) return get().cancelReview()
      set({ state: services.useCases.saveReview(current.state, verdict), reviewing: null, reviewProgress: null })
    } catch (e) {
      if (!isCurrent()) return
      set({ reviewing: null, reviewProgress: null, verdictError: e instanceof Error ? e.message : 'No se pudo revisar la compra.' })
    }
  },

  cancelReview() {
    const controller = get().reviewing
    if (!controller) return
    set({ reviewing: null, reviewProgress: null, verdictError: null, reviewNotice: 'Cancelaste la revisión. Puedes iniciarla otra vez cuando quieras.' })
    controller.abort()
  },
})
