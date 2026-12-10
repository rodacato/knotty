import { bedPhases } from '../bedGuide'
import { MATTRESS_LIP, cm, drawersShort } from '../common'
import type { FurnitureModule } from '../module'
import { buildBed } from './build'
import { describeBedChanges } from './describe'
import { bedFields } from './fields'
import { BED_PARTS } from './parts'
import { BED_LABELS, BedPlan, MAX_DRAWERS_PER_SIDE, bedRules } from './schema'

export { BED_LABELS, BedPlan, MAX_DRAWERS_PER_SIDE, buildBed }

export const bedModule: FurnitureModule<BedPlan> = {
  kind: 'bed',
  schema: BedPlan,
  rules: bedRules,
  label: 'una cama',
  expert: { what: 'a bed (a base with or without drawers, and a headboard)' },
  build: buildBed,
  phases: bedPhases,
  builtAsAsked: (plan, design) => drawersShort(design, plan.drawers.side === 'none' ? 0 : plan.drawers.count * (plan.drawers.side === 'both' ? 2 : 1), 'bajo esa cama'),
  describeChanges: describeBedChanges,
  // Its length and width come from the mattress; its height is the headboard's, or the base's without one.
  resize: (plan, axis, value) =>
    axis !== 'y'
      ? { ok: false, message: 'El largo y el ancho de la cama salen del colchón: cambia el colchón en la ficha.' }
      : { ok: true, plan: plan.headboard.style === 'none' ? { ...plan, height: value - (plan.lip ? MATTRESS_LIP : 0) } : { ...plan, headboard: { ...plan.headboard, height: value } } },
  // Its measures come from the mattress, not from the ones the person gave.
  withMeasures: (plan) => plan,
  // Along x runs its length: it reads as its width by its length.
  summary: (plan, { width, depth }) => `${cm(depth)} × ${cm(width)} · ${BED_LABELS.mattress[plan.mattress].phrase}`,
  measuresNote: (plan, { width, height, depth }) => `Las medidas salen del ${BED_LABELS.mattress[plan.mattress].phrase}: la cama mide ${depth / 10} × ${width / 10} cm${plan.headboard.style === 'none' ? '' : `, y ${height / 10} cm de alto con la cabecera`}.`,
  traceLabel: (plan) => `Cama ${plan.mattress}`,
  fields: bedFields,
  parts: BED_PARTS,
}
