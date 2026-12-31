import { describeChange } from '../../domain/editing/changes/changes'
import type { Design, Piece } from '../../domain/design/schema'
import type { Catalog } from '../../domain/materials/catalog'
import type { Finding } from '../../domain/checks/structure/finding'
import { newCriticals } from '../../domain/checks/structure/review'
import type { DesignError } from '../../domain/design/validation/errors'
import type { AdjustmentResponse } from '../../ports/LLMProvider'
import type { Accepted, Candidate } from './candidate'
import { holdText, namesHeld } from './copy'
import { mentionedBy } from './mentions'

/** Pieces that hold the furniture up: the expert does not take them away unasked. */
const STRUCTURAL = new Set(['side', 'bottom', 'top', 'divider', 'back', 'kick', 'apron', 'brace'])
const TAKES_AWAY = 'quit|elimin|sac|borr|remuev|remov'
const REMOVAL = new RegExp(`\\b(${TAKES_AWAY}|sin )`, 'i')
const NO = '(?<!\\p{L})(?:no|ni|nunca|jamas|tampoco)(?!\\p{L})'
/** A «no» forbids with the subjunctive («no quites») and leaves the imperative alone («no cabe, quita el zoclo»), so the verb's form tells them apart. */
const DENIED = [
  `(?<=${NO}[^.;?!…\\n]*)(?<!\\p{L})(?:(?:quit|elimin|saqu|borr)e[sn]?|remueva[sn]?)(?!\\p{L})`,
  `${NO} (?:(?:quiero|necesito|necesitas|debes|deberias|hace falta|es necesario|hay que|tienes que|vayas a) )?(?:${TAKES_AWAY})[aei]r`,
  `${NO} (?:(?:lo|la|los|las|me|se) )*(?:dej|qued|hag|quier)\\p{L}* sin `,
  `(?<!\\p{L})sin (?:(?:que|tener|necesidad|de|se|le|les|me|lo|la|los|las) )*(?:${TAKES_AWAY})`,
].map((pattern) => new RegExp(pattern, 'giu'))

/** The request itself asks to take something away. Read without accents: «quítale» is «quita» with a pronoun. */
const asksRemoval = (request: string) => REMOVAL.test(DENIED.reduce((text, denied) => text.replace(denied, ''), request.normalize('NFD').replace(/\p{M}/gu, '')))

export interface Judging {
  /** The design the change was asked on, and its findings. */
  design: Design
  before: Finding[]
  /** The expert's operations tried on `design`; null when it brought none. */
  candidate: Candidate | null
  response: Pick<AdjustmentResponse, 'questions'>
  /** Requirements the person already had that the change drops or rewrites, by their text. */
  changedRequirements?: string[]
  request: string
  /** The proposal that waits, when this request follows up on it: what it takes away and was not held for was asked already. */
  pending?: { design: Design; holds: string[] } | null
  catalog: Catalog
  /**
   * The path's policy for new critical findings. Piece by piece, the expert gets one extra round to answer for them
   * before the person sees them. Through the plan there is no extra round: the change waits for the person at once with
   * the rules' options, which saves a call, and Knotty builds those options itself when one is chosen.
   */
  extraRound: boolean
  /** The expert already had its extra round for new critical findings. */
  criticalsReviewed: boolean
  /** Knotty read the request as a field of the plan: what that field takes away is what was asked («Con zoclo» removes the legs). */
  readAsPlanField?: boolean
}

export type Verdict =
  /** No change: the expert only answers. */
  | { kind: 'answer' }
  /** The change breaks the design: back to the expert with the errors. */
  | { kind: 'retry'; reason: 'invalid'; errors: DesignError[] }
  /** Valid, but with new critical findings: on a path with an extra round, the expert gets one more look at them before the person does. */
  | { kind: 'retry'; reason: 'criticals'; criticals: Finding[] }
  /** Valid, but it waits for the person: `holds` (unasked removals, open questions, a changed requirement) or `critical` findings. */
  | { kind: 'pending'; candidate: Accepted; holds: string[]; critical: Finding[] }
  /** A new version; `unresolved` are errors the design already had and still has. */
  | { kind: 'applied'; candidate: Accepted; unresolved: DesignError[] }

/** What becomes of an expert's change: pure, so every way it can go is tested on its own. */
export function judge({ design, before, candidate, response, changedRequirements = [], request, pending = null, catalog, extraRound, criticalsReviewed, readAsPlanField = false }: Judging): Verdict {
  if (!candidate) return { kind: 'answer' }
  if (!candidate.ok) return { kind: 'retry', reason: 'invalid', errors: candidate.errors }
  const { design: next, analysis } = candidate
  const mentioned = mentionedBy(request, design.pieces.filter((p) => STRUCTURAL.has(p.role)))
  const heldBefore = new Set(pending?.holds.flatMap(namesHeld))
  const askedBefore = (piece: Piece) => !!pending && !pending.design.pieces.some((p) => p.id === piece.id) && !heldBefore.has(piece.name)
  const asked = (piece: Piece) => readAsPlanField || (asksRemoval(request) && (mentioned(piece) || askedBefore(piece)))
  const unasked = describeChange(design, next, catalog).direct.filter((c) => {
    const piece = c.kind === 'removed' && design.pieces.find((p) => p.id === c.id)
    return piece && STRUCTURAL.has(piece.role) && !asked(piece)
  })
  const holds = [
    ...(unasked.length ? [holdText.removesStructure(unasked.map((c) => c.name))] : []),
    ...(response.questions.length ? [holdText.askedQuestions] : []),
    ...(changedRequirements.length ? [holdText.changesRequirements(changedRequirements)] : []),
  ]
  if (holds.length) return { kind: 'pending', candidate, holds, critical: [] }
  // Only the person accepts a risk, from the notice: the expert's word is not their consent.
  const criticals = newCriticals(before, analysis.valid ? analysis.findings : [])
  // Questions already held the change above, so here the expert has asked nothing.
  if (criticals.length && extraRound && !criticalsReviewed) return { kind: 'retry', reason: 'criticals', criticals }
  if (criticals.length) return { kind: 'pending', candidate, holds: [], critical: criticals }
  return { kind: 'applied', candidate, unresolved: analysis.valid ? [] : analysis.errors }
}
