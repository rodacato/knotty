import { describe, expect, it } from 'vitest'
import { analyze } from '../../domain/checks/analysis'
import { exampleBookcase } from '../../domain/furniture/fixtures/bookcase'
import { testCatalog } from '../../domain/furniture/fixtures/catalog.test-util'
import { ref } from '../../domain/design/builders'
import type { Operation } from '../../domain/editing/operations/schema'
import type { Finding } from '../../domain/checks/structure/finding'
import type { DesignError } from '../../domain/design/validation/errors'
import { tryCandidate, type Accepted, type Candidate } from './candidate'
import { judge, type Judging, type Verdict } from './judge'

const design = exampleBookcase
const initial = analyze(design, testCatalog)
const before = initial.valid ? initial.findings : []

const thinnerShelf: Operation[] = [{ op: 'changeMaterial', ids: ['shelf-1'], material: 'T15' }]
const removeKick: Operation[] = [{ op: 'removePiece', id: 'kick' }]
/** The sides grow over the back's thickness, so the furniture keeps its depth. */
const removeBack: Operation[] = [
  ...['side-left', 'side-right'].map((id): Operation => ({ op: 'resize', id, axis: 'z', end: 'from', at: ref('furniture.z0') })),
  { op: 'removePiece', id: 'back' },
]
const sag: Finding = { code: 'R1_SAG', severity: 'critical', pieces: ['shelf-1'], message: 'Se pandea.', data: {}, alternatives: [] }
const leftover: DesignError = { code: 'E_OVERLAP', message: 'Se enciman "shelf-1" y "side-left".' }

const tried = (operations: Operation[]) => tryCandidate(design, operations, testCatalog, [])
const accepted = (operations: Operation[]): Accepted => {
  const c = tried(operations)
  if (!c.ok) throw new Error('the fixture change should be valid')
  return c
}
/** The same valid change, as if the rules found `extra` on it. */
const withFindings = (c: Accepted, extra: Finding[]): Accepted => (c.analysis.valid ? { ...c, analysis: { ...c.analysis, findings: [...c.analysis.findings, ...extra] } } : c)
/** A change the design accepts although it still carries an error it already had. */
const stillBroken = (c: Accepted): Candidate => ({ ...c, analysis: { valid: false, errors: [leftover] } })

const question = { text: '¿Cuánto peso?', options: ['Poco', 'Mucho'] }
const base: Judging = { design, before, candidate: null, response: { questions: [] }, request: 'Hazlo más ligero', catalog: testCatalog, extraRound: true, criticalsReviewed: false }
/** The plan path: the same holds, but no extra round for new critical findings. */
const plan: Partial<Judging> = { extraRound: false }

/** What a verdict says, without the designs it carries. */
const summary = (v: Verdict) => {
  switch (v.kind) {
    case 'answer':
      return { kind: v.kind }
    case 'retry':
      return v.reason === 'invalid' ? { kind: v.kind, reason: v.reason, errors: v.errors.map((e) => e.code) } : { kind: v.kind, reason: v.reason, criticals: v.criticals.map((h) => h.code) }
    case 'pending':
      return { kind: v.kind, holds: v.holds, critical: v.critical.map((h) => h.code) }
    case 'applied':
      return { kind: v.kind, unresolved: v.unresolved.map((e) => e.code) }
  }
}

const CASES: { name: string; judging: Partial<Judging>; expected: ReturnType<typeof summary> }[] = [
  { name: 'no operations: the expert only answers', judging: {}, expected: { kind: 'answer' } },
  {
    name: 'operations that cannot be applied go back to the expert with the errors',
    judging: { candidate: tried([{ op: 'removePiece', id: 'nowhere' }]) },
    expected: { kind: 'retry', reason: 'invalid', errors: ['E_UNKNOWN_PIECE'] },
  },
  {
    name: 'a candidate that adds errors goes back with all of them',
    judging: { candidate: { ok: false, errors: [leftover], added: [leftover], repairs: [] } },
    expected: { kind: 'retry', reason: 'invalid', errors: ['E_OVERLAP'] },
  },
  { name: 'a clean change is applied', judging: { candidate: accepted(thinnerShelf) }, expected: { kind: 'applied', unresolved: [] } },
  {
    name: 'a change that keeps errors the design already had is applied, and says they remain',
    judging: { candidate: stillBroken(accepted(thinnerShelf)) },
    expected: { kind: 'applied', unresolved: ['E_OVERLAP'] },
  },
  {
    name: 'structure removed unasked waits for the person',
    judging: { candidate: accepted(removeKick) },
    expected: { kind: 'pending', holds: ['Quiere quitar Zoclo, que sostienen el mueble y no pediste quitar.'], critical: [] },
  },
  { name: 'structure removed on request is applied', judging: { candidate: accepted(removeKick), request: 'Quita el zoclo' }, expected: { kind: 'applied', unresolved: [] } },
  {
    name: 'a change that comes with questions waits for the answers',
    judging: { candidate: accepted(thinnerShelf), response: { questions: [question] } },
    expected: { kind: 'pending', holds: ['Hizo preguntas: el cambio espera tus respuestas.'], critical: [] },
  },
  {
    name: 'unasked removal and questions are both said',
    judging: { candidate: accepted(removeKick), response: { questions: [question] } },
    expected: { kind: 'pending', holds: ['Quiere quitar Zoclo, que sostienen el mueble y no pediste quitar.', 'Hizo preguntas: el cambio espera tus respuestas.'], critical: [] },
  },
  {
    name: 'a new critical finding earns the expert one extra round',
    judging: { candidate: withFindings(accepted(thinnerShelf), [sag]) },
    expected: { kind: 'retry', reason: 'criticals', criticals: ['R1_SAG'] },
  },
  {
    name: 'after that round, a new critical finding waits for the person',
    judging: { candidate: withFindings(accepted(thinnerShelf), [sag]), criticalsReviewed: true },
    expected: { kind: 'pending', holds: [], critical: ['R1_SAG'] },
  },
  {
    name: 'questions hold the change before any critical finding is looked at',
    judging: { candidate: withFindings(accepted(thinnerShelf), [sag]), response: { questions: [question] } },
    expected: { kind: 'pending', holds: ['Hizo preguntas: el cambio espera tus respuestas.'], critical: [] },
  },
  {
    name: 'a critical finding the design already had does not hold the change',
    judging: { candidate: withFindings(accepted(thinnerShelf), [sag]), before: [...before, sag] },
    expected: { kind: 'applied', unresolved: [] },
  },
  {
    name: 'findings are not looked at on a design that still has errors',
    judging: { candidate: stillBroken(withFindings(accepted(thinnerShelf), [sag])) },
    expected: { kind: 'applied', unresolved: ['E_OVERLAP'] },
  },
  { name: 'plan: a clean change is applied', judging: { ...plan, candidate: accepted(thinnerShelf) }, expected: { kind: 'applied', unresolved: [] } },
  {
    name: 'plan: a new critical finding waits for the person at once, with no extra round',
    judging: { ...plan, candidate: withFindings(accepted(thinnerShelf), [sag]) },
    expected: { kind: 'pending', holds: [], critical: ['R1_SAG'] },
  },
  {
    name: 'plan: a change that comes with questions waits for the answers',
    judging: { ...plan, candidate: withFindings(accepted(thinnerShelf), [sag]), response: { questions: [question] } },
    expected: { kind: 'pending', holds: ['Hizo preguntas: el cambio espera tus respuestas.'], critical: [] },
  },
  {
    name: 'plan: structure removed unasked waits for the person',
    judging: { ...plan, candidate: accepted(removeKick) },
    expected: { kind: 'pending', holds: ['Quiere quitar Zoclo, que sostienen el mueble y no pediste quitar.'], critical: [] },
  },
  { name: 'plan: structure removed on request is applied', judging: { ...plan, candidate: accepted(removeKick), request: 'Quita el zoclo' }, expected: { kind: 'applied', unresolved: [] } },
]

/** The bookcase loses its kick: held unless the request asks to take something away. */
const REQUESTS: { request: string; asks: boolean }[] = [
  { request: 'No quites el zoclo, hazlo más alto', asks: false },
  { request: 'Hazlo más alto pero no le quites el zoclo', asks: false },
  { request: 'No quiero que elimines nada', asks: false },
  { request: 'Nunca saques el zoclo ni borres los lados', asks: false },
  { request: 'Hazlo más alto sin quitar el zoclo', asks: false },
  { request: 'No lo dejes sin zoclo', asks: false },
  { request: 'No quiero que quites el zoclo y elimines el respaldo', asks: false },
  { request: 'No quites, elimines o borres nada', asks: false },
  { request: 'No quitar el zoclo', asks: false },
  { request: 'No hace falta quitar el zoclo', asks: false },
  { request: 'Hazlo más alto sin tener que quitar el zoclo', asks: false },
  { request: 'Hazlo más alto sin necesidad de quitar el zoclo', asks: false },
  { request: 'Hazlo más alto sin que se le quite el zoclo', asks: false },
  { request: 'Quita el zoclo', asks: true },
  { request: 'Quita el zoclo que no me gusta', asks: true },
  { request: 'No me gusta, quita el zoclo', asks: true },
  { request: 'No quites el respaldo y quita el zoclo', asks: true },
  { request: 'Quita el zoclo sin quitar el respaldo', asks: true },
  { request: 'Hazlo sin zoclo', asks: true },
  { request: 'Quítale el zoclo', asks: true },
  { request: 'El zoclo sácalo', asks: true },
  { request: 'Elimínalo', asks: true },
  { request: 'Bórrale el zoclo', asks: true },
  { request: 'Remuévelo', asks: true },
  { request: 'No quites el respaldo, quítale el zoclo', asks: true },
  { request: 'Jamás le quites el zoclo', asks: false },
  { request: 'No deberías quitar el zoclo', asks: false },
  { request: 'Si no cabe quita el zoclo', asks: true },
  { request: 'Si no cabe hazlo sin zoclo', asks: true },
  { request: '¿Por qué no le quitas el zoclo?', asks: true },
  { request: '¿No puedes quitar el zoclo?', asks: true },
  { request: 'No hay problema si quitas el zoclo', asks: true },
  { request: 'No quites el respaldo — quita el zoclo', asks: true },
  { request: 'No me gusta así. Quiero que quites el zoclo', asks: true },
  { request: 'Para el niño quita el zoclo', asks: true },
]

const BACK_HELD = 'Quiere quitar Trasera, que sostienen el mueble y no pediste quitar.'
const KICK_HELD = 'Quiere quitar Zoclo, que sostienen el mueble y no pediste quitar.'

/** The bookcase loses its kick and its back: what the request does not mention is held. */
const NAMED: { request: string; holds: string[] }[] = [
  { request: 'Quita el zoclo', holds: [BACK_HELD] },
  { request: 'Quita el respaldo', holds: [KICK_HELD] },
  { request: 'El zoclo no me gusta, quítalo', holds: [BACK_HELD] },
  { request: 'Quita una de las repisas', holds: ['Quiere quitar Trasera, Zoclo, que sostienen el mueble y no pediste quitar.'] },
  { request: 'Quita el zoclo y el respaldo', holds: [] },
  { request: 'Elimínalo', holds: [] },
]

describe('judge: what becomes of the expert’s change', () => {
  it.each(CASES)('$name', ({ judging, expected }) => {
    expect(summary(judge({ ...base, ...judging }))).toEqual(expected)
  })

  it.each(REQUESTS)('«$request» asks for a removal: $asks', ({ request, asks }) => {
    expect(judge({ ...base, candidate: accepted(removeKick), request }).kind).toBe(asks ? 'applied' : 'pending')
  })

  it('names another piece: «Quita el zoclo» holds a change that removes the back', () => {
    expect(summary(judge({ ...base, candidate: accepted(removeBack), request: 'Quita el zoclo' }))).toEqual({ kind: 'pending', holds: [BACK_HELD], critical: [] })
  })

  it.each(NAMED)('names another piece: «$request» holds $holds', ({ request, holds }) => {
    const candidate = accepted([...removeKick, ...removeBack])
    const verdict = judge({ ...base, candidate, request, before: candidate.analysis.valid ? candidate.analysis.findings : [] })
    expect(verdict.kind === 'pending' ? verdict.holds : []).toEqual(holds)
    expect(verdict.kind).toBe(holds.length ? 'pending' : 'applied')
  })

  it('a follow-up covers what the waiting proposal takes away, unless it was held for it', () => {
    const candidate = accepted([...removeKick, ...removeBack])
    const pending = { design: accepted(removeBack).design, holds: [] }
    const holdsAfter = (waiting: Judging['pending']) => {
      const verdict = judge({ ...base, candidate, request: 'Quita también el zoclo', pending: waiting, before: candidate.analysis.valid ? candidate.analysis.findings : [] })
      return verdict.kind === 'pending' ? verdict.holds : []
    }
    expect(holdsAfter(pending)).toEqual([])
    expect(holdsAfter({ ...pending, holds: [BACK_HELD] })).toEqual([BACK_HELD])
    expect(holdsAfter({ ...pending, holds: ['Cambia o quita algo que tú dijiste: «Trasera de 6 mm». Aplícalo solo si ya no es cierto.'] })).toEqual([])
    expect(holdsAfter({ design, holds: [] })).toEqual([BACK_HELD])
  })

  it('a drawer’s own pieces do not decide what a request mentions', () => {
    const candidate = accepted(removeBack)
    const drawer = { ...design.pieces.find((p) => p.id === 'shelf-1')!, id: 'drawer-1-bottom', name: 'Fondo de cajón 1', role: 'drawer-bottom' as const }
    const judging = { ...base, candidate, request: 'Quita el fondo', before: candidate.analysis.valid ? candidate.analysis.findings : [] }
    expect(judge({ ...judging, design: { ...design, pieces: [...design.pieces, drawer] } }).kind).toBe('applied')
  })

  it('a request that says not to remove the back holds a change that removes it', () => {
    const candidate = accepted(removeBack)
    expect(summary(judge({ ...base, candidate, request: 'No quites el respaldo, hazlo más alto' }))).toEqual({
      kind: 'pending',
      holds: ['Quiere quitar Trasera, que sostienen el mueble y no pediste quitar.'],
      critical: [],
    })
    expect(judge({ ...base, candidate, request: 'Quita el respaldo', criticalsReviewed: true, before: candidate.analysis.valid ? candidate.analysis.findings : [] }).kind).toBe('applied')
  })

  it('pending and applied verdicts carry the candidate the change produced', () => {
    const candidate = accepted(removeKick)
    const verdict = judge({ ...base, candidate })
    expect(verdict.kind === 'pending' && verdict.candidate).toBe(candidate)
  })
})
