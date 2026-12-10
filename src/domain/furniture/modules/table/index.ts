import { DIMENSION_OF_AXIS } from '../../../design/schema'
import { drawersShort, measuresSummary } from '../common'
import type { FurnitureModule } from '../module'
import { tablePhases } from '../tableGuide'
import { buildTable } from './build'
import { describeTableChanges } from './describe'
import { tableFields } from './fields'
import { TABLE_PARTS } from './parts'
import { settleTable, TABLE_USE, tableForUse, TablePlan, tableRules } from './schema'

export { MAX_PEDESTAL_DRAWERS, TABLE_KIND, TABLE_LABELS, TABLE_SOURCES, TablePlan, TYPICAL_TABLE_DIMENSIONS, settleTable, tableForUse } from './schema'
export { buildTable } from './build'

export const tableModule: FurnitureModule<TablePlan> = {
  kind: 'table',
  schema: TablePlan,
  rules: tableRules,
  label: 'una mesa',
  expert: { what: 'a table or a desk' },
  build: buildTable,
  phases: tablePhases,
  builtAsAsked: (plan, design) => drawersShort(design, plan.use === 'desk' && plan.pedestal.side !== 'none' ? plan.pedestal.drawers : 0, 'en esa cajonera'),
  describeChanges: describeTableChanges,
  settle: settleTable,
  forKind: (plan, kind) => {
    const use = TABLE_USE[kind]
    return use ? tableForUse(plan, use) : null
  },
  isUnchanged: (before, after) => describeTableChanges(before, after).length === 0,
  resize: (plan, axis, value) => ({ ok: true, plan: { ...plan, dimensions: { ...plan.dimensions, [DIMENSION_OF_AXIS[axis]]: value } } }),
  withMeasures: (plan, { width, height, depth }) => ({ ...plan, dimensions: { width, height, depth } }),
  summary: (_, dimensions) => measuresSummary(dimensions),
  measuresNote: () => null,
  traceLabel: (plan) => `Mesa (${plan.use})`,
  fields: tableFields,
  parts: TABLE_PARTS,
}
