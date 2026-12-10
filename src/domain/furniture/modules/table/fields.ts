import { assemblyFields } from '../assembly'
import { PLAN_MEASURE } from '../common'
import { edgeBandingField } from '../edgeBanding'
import { choice, fromLabels, material, note, number, numbers, optionsOf, section, stepper, yesNo, type FieldSpec } from '../fields'
import { LEANING_LEG_STYLE_LABELS, legStyleField } from '../legs'
import { isDesk, MAX_OVERHANG, MAX_PEDESTAL_DRAWERS, pedestalPulls, TABLE_LABELS, tableForUse, type TablePlan } from './schema'

const withSize = (plan: TablePlan, size: Partial<TablePlan['dimensions']>): TablePlan => ({ ...plan, dimensions: { ...plan.dimensions, ...size } })

/** A table's or desk's plan: what it is for sets its heights and parts; measures, overhang, shelf and pedestal are choices. */
export const tableFields: FieldSpec<TablePlan>[] = [
  section('Qué es', [
    choice({
      key: 'use',
      label: 'Uso',
      lockedByDefault: true,
      options: optionsOf(TABLE_LABELS.use),
      get: (p) => p.use,
      set: tableForUse,
    }),
  ]),
  section('Medidas', [
    numbers(3, [
      number({ key: 'dimensions.height', label: 'Alto', ...PLAN_MEASURE, lockedByDefault: true, get: (p) => p.dimensions.height, set: (p, height) => withSize(p, { height }) }),
      number({ key: 'dimensions.width', label: 'Largo', ...PLAN_MEASURE, get: (p) => p.dimensions.width, set: (p, width) => withSize(p, { width }) }),
      number({ key: 'dimensions.depth', label: 'Fondo', ...PLAN_MEASURE, get: (p) => p.dimensions.depth, set: (p, depth) => withSize(p, { depth }) }),
    ]),
    numbers(2, [number({ key: 'overhang', label: 'La cubierta sobresale', min: 0, max: MAX_OVERHANG, get: (p) => p.overhang, set: (p, overhang) => ({ ...p, overhang: Math.min(MAX_OVERHANG, Math.max(0, overhang)) }) })]),
    choice({ key: 'corners', label: 'Esquinas de la cubierta', ...fromLabels(TABLE_LABELS.corners), get: (p) => p.corners ?? 'square', set: (p, corners) => ({ ...p, corners }) }),
    yesNo({ key: 'cable', label: 'Pasacables en la cubierta', visibleWhen: (p) => p.use === 'desk' || p.use === 'standing', get: (p) => !!p.cable, set: (p, cable) => ({ ...p, cable }) }),
    material({ key: 'material', label: 'Triplay', use: 'carcass', get: (p) => p.material, set: (p, material) => ({ ...p, material }) }),
    edgeBandingField<TablePlan>(),
  ]),
  section('Patas', [
    choice({ key: 'legs', label: 'Patas', part: 'Patas', lockedByDefault: true, ...fromLabels(TABLE_LABELS.legs), get: (p) => p.legs, set: (p, legs) => ({ ...p, legs }) }),
    legStyleField((p) => p.legs === 'legs', LEANING_LEG_STYLE_LABELS),
    choice({ key: 'stretcher', label: 'Travesaño bajo', part: 'Patas', ...fromLabels(TABLE_LABELS.stretcher), visibleWhen: (p) => p.legs === 'legs', get: (p) => p.stretcher ?? 'none', set: (p, stretcher) => ({ ...p, stretcher }) }),
  ]),
  section((p) => (isDesk(p) ? 'Cajonera' : 'Abajo'), [
    choice({
      key: 'pedestal.side',
      label: 'Lado',
      ariaLabel: 'Lado de la cajonera',
      ...fromLabels(TABLE_LABELS.pedestal),
      visibleWhen: isDesk,
      get: (p) => p.pedestal.side,
      // A pedestal has at least one drawer; none, none.
      set: (p, side) => ({ ...p, pedestal: { ...p.pedestal, side, drawers: side === 'none' ? 0 : Math.max(1, p.pedestal.drawers) } }),
    }),
    stepper({ key: 'pedestal.drawers', label: 'Cajones', ariaLabel: 'cajones de la cajonera', min: 1, max: MAX_PEDESTAL_DRAWERS, visibleWhen: (p) => isDesk(p) && p.pedestal.side !== 'none', get: (p) => p.pedestal.drawers, set: (p, drawers) => ({ ...p, pedestal: { ...p.pedestal, drawers } }) }),
    choice({ key: 'pedestal.pulls', label: 'Jaladeras', ...fromLabels(TABLE_LABELS.pulls), visibleWhen: (p) => isDesk(p) && p.pedestal.side !== 'none', get: pedestalPulls, set: (p, pulls) => ({ ...p, pedestal: { ...p.pedestal, pulls } }) }),
    yesNo({ key: 'shelf', label: 'Repisa baja', visibleWhen: (p) => !isDesk(p), get: (p) => p.shelf, set: (p, shelf) => ({ ...p, shelf }) }),
  ]),
  section('Armado', [...assemblyFields<TablePlan>(), note('Cada extremo de la mesa se pega aparte, y los faldones largos con sus travesaños. La cubierta se atornilla encima al final.', (p) => !!p.assembly && p.assembly !== 'glued', 'assembly')]),
]
