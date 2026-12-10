import { DIMENSION_OF_AXIS } from '../../../design/schema'
import { cabinetPhases } from '../cabinetGuide'
import { measuresSummary } from '../common'
import type { FurnitureModule, QuickSpec } from '../module'
import { buildCabinet } from './build'
import { cabinetBuiltAsAsked, describeCabinetChanges } from './describe'
import { cabinetFields } from './fields'
import { CABINET_PARTS } from './parts'
import { cabinetRules } from './rules'
import { CabinetPlan, ExpertCabinetPlan } from './schema'

export {
  CabinetConstruction,
  CellChoices,
  CELL_CHOICES,
  doorsIn,
  choicesFor,
  cellOptions,
  shelvesFor,
  withContent,
  pullsIn,
  choiceIn,
  DEFAULT_CONSTRUCTION,
  PlanCell,
  PlanColumn,
  leafCells,
  ExpertColumns,
  CabinetPlan,
  ExpertCabinetPlan,
  kickOf,
  hangs,
  passesCables,
  SLIDING_HINT,
  CABINET_LABELS,
  frontedCells,
} from './schema'
export type { CellChoice } from './schema'
export { buildCabinet } from './build'
export { CABINET_PARTS } from './parts'

/** What is quick in a cabinet: its measures and the counts of drawers, doors and open niches. */
const cabinetQuick: QuickSpec = {
  measures: true,
  counts: ['drawer', 'door', 'open'],
}

export const cabinetModule: FurnitureModule<CabinetPlan, ExpertCabinetPlan> = {
  kind: 'cabinet',
  schema: CabinetPlan,
  rules: cabinetRules,
  label: 'un gabinete',
  expert: { what: 'a cabinet (a box with columns and openings)', schema: ExpertCabinetPlan, checkPartsCount: true },
  build: buildCabinet,
  builtAsAsked: cabinetBuiltAsAsked,
  phases: cabinetPhases,
  describeChanges: describeCabinetChanges,
  resize: (plan, axis, value) => ({ ok: true, plan: { ...plan, dimensions: { ...plan.dimensions, [DIMENSION_OF_AXIS[axis]]: value } } }),
  withMeasures: (plan, { width, height, depth }) => ({ ...plan, dimensions: { width, height, depth } }),
  summary: (_, dimensions) => measuresSummary(dimensions),
  measuresNote: () => null,
  traceLabel: (plan) => `Gabinete de ${plan.columns.length} ${plan.columns.length === 1 ? 'columna' : 'columnas'}`,
  fields: cabinetFields,
  quick: cabinetQuick,
  parts: CABINET_PARTS,
}
