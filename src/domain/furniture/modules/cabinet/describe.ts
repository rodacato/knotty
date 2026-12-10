import { lifts } from '../../../design/doors'
import type { Design } from '../../../design/schema'
import { describeAssembly } from '../assembly'
import { drawersShort, lower } from '../common'
import { describeEdgeBanding } from '../edgeBanding'
import { describeLegStyle } from '../legs'
import { CABINET_LABELS, frontedCells, leafCells, shown, toppedByLid, type CabinetConstruction, type CabinetPlan, type PlanCell } from './schema'

const count = (plan: CabinetPlan, content: PlanCell['content']) => leafCells(plan.columns).filter((c) => c.content === content).length
const layout = (plan: CabinetPlan) => JSON.stringify(plan.columns)

/** How a count of cells reads, one and many. */
const COUNTED: Record<PlanCell['content'], [string, string]> = { open: ['hueco abierto', 'huecos abiertos'], drawer: ['cajón', 'cajones'], door: ['puerta', 'puertas'], closed: ['hueco tapado', 'huecos tapados'], chest: ['baúl', 'baúles'], void: ['hueco vacío', 'huecos vacíos'] }

export function describeCabinetChanges(before: CabinetPlan, after: CabinetPlan): string[] {
  const changes: string[] = []
  const a = before.dimensions
  const b = after.dimensions
  if (a.height !== b.height || a.width !== b.width || a.depth !== b.depth) changes.push(`medidas ${b.height} × ${b.width} × ${b.depth} mm`)
  if (before.material !== after.material) changes.push(`material ${after.material}`)
  if (before.base !== after.base) changes.push(CABINET_LABELS.base[after.base].phrase)
  if (after.base === 'kick' && (before.kick ?? 'low') !== (after.kick ?? 'low')) changes.push(CABINET_LABELS.kick[after.kick ?? 'low'].phrase)
  if (after.base === 'legs' && before.legHeight !== after.legHeight) changes.push(`patas de ${after.legHeight} mm`)
  if (after.base === 'legs') changes.push(...describeLegStyle(before, after))
  if (before.wallMounted !== after.wallMounted) changes.push(after.wallMounted ? 'anclado al muro' : 'sin anclar')
  for (const key of Object.keys(CABINET_LABELS.construction) as (keyof CabinetConstruction)[]) {
    const [was, is] = [shown(before, key), shown(after, key)]
    if (was === is) continue
    const { label, options } = CABINET_LABELS.construction[key] as { label: string; options: Record<string, string> }
    changes.push(`${lower(label)} ${lower(options[is])}`)
  }
  if (before.columns.length !== after.columns.length) changes.push(`${after.columns.length} ${after.columns.length === 1 ? 'columna' : 'columnas'}`)
  for (const content of Object.keys(CABINET_LABELS.cell) as PlanCell['content'][]) {
    const [was, is] = [count(before, content), count(after, content)]
    if (was !== is) changes.push(is ? `${is} ${COUNTED[content][is === 1 ? 0 : 1]}` : `sin ${COUNTED[content][1]}`)
  }
  if (!changes.length && layout(before) !== layout(after)) changes.push('distribución de los huecos')
  return [...changes, ...describeAssembly(before, after), ...describeEdgeBanding(before, after)]
}

export const doorLeavesAsked = (plan: CabinetPlan) => frontedCells(plan).reduce((n, c) => n + (c.content === 'door' ? Math.min(c.doors ?? 1, 2) : 0), 0)

export function cabinetBuiltAsAsked(plan: CabinetPlan, design: Design): string | null {
  const drawers = drawersShort(design, count(plan, 'drawer'), 'en esos huecos')
  if (drawers) return drawers
  if (design.pieces.filter((p) => p.role === 'door' && !lifts(design, p.id)).length !== doorLeavesAsked(plan)) return 'Una puerta no quedó como se pidió.'
  if (design.pieces.filter((p) => lifts(design, p.id)).length !== (toppedByLid(plan) ? count(plan, 'chest') - plan.columns.length + 1 : count(plan, 'chest'))) return 'Un baúl se quedó sin el hueco abierto de encima, por donde abre su tapa.'
  return null
}
