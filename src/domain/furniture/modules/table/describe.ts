import { overallSize } from '../../../design/schema'
import { describeAssembly } from '../assembly'
import { lower } from '../common'
import { describeEdgeBanding } from '../edgeBanding'
import { describeLegStyle } from '../legs'
import { passesCables, pedestalPulls, stretcherOf, TABLE_LABELS, type TablePlan } from './schema'

export function describeTableChanges(before: TablePlan, after: TablePlan): string[] {
  const changes: string[] = []
  if (before.use !== after.use) changes.push(`ahora ${lower(TABLE_LABELS.use[after.use].name)}`)
  else if (before.name !== after.name) changes.push(`se llama «${after.name}»`)
  const [a, b] = [before.dimensions, after.dimensions]
  if (a.height !== b.height || a.width !== b.width || a.depth !== b.depth) changes.push(`medidas ${overallSize(b)}`)
  if (before.material !== after.material) changes.push(`material ${after.material}`)
  if (before.overhang !== after.overhang) changes.push(after.overhang ? `cubierta que sobresale ${after.overhang} mm` : 'costados a la orilla')
  if ((before.corners ?? 'square') !== (after.corners ?? 'square')) changes.push(TABLE_LABELS.corners[after.corners ?? 'square'].phrase)
  if (passesCables(before) !== passesCables(after)) changes.push(passesCables(after) ? 'con pasacables' : 'sin pasacables')
  if (before.shelf !== after.shelf) changes.push(after.shelf ? 'con repisa baja' : 'sin repisa baja')
  if (before.legs !== after.legs) changes.push(TABLE_LABELS.legs[after.legs].phrase)
  if (after.legs === 'legs') changes.push(...describeLegStyle(before, after))
  if (stretcherOf(before) !== stretcherOf(after)) changes.push(TABLE_LABELS.stretcher[stretcherOf(after)].phrase)
  if (before.pedestal.side !== after.pedestal.side) changes.push(TABLE_LABELS.pedestal[after.pedestal.side].phrase)
  if (after.pedestal.side !== 'none' && before.pedestal.drawers !== after.pedestal.drawers) changes.push(`${after.pedestal.drawers} ${after.pedestal.drawers === 1 ? 'cajón' : 'cajones'} en la cajonera`)
  if (after.pedestal.side !== 'none' && pedestalPulls(before) !== pedestalPulls(after)) changes.push(TABLE_LABELS.pulls[pedestalPulls(after)].phrase)
  return [...changes, ...describeAssembly(before, after), ...describeEdgeBanding(before, after)]
}
