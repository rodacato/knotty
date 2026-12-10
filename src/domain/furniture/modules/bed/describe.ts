import { describeAssembly } from '../assembly'
import { describeEdgeBanding } from '../edgeBanding'
import { describeLegStyle } from '../legs'
import { BED_LABELS, drawerBuild, type BedPlan } from './schema'

export function describeBedChanges(before: BedPlan, after: BedPlan): string[] {
  const changes: string[] = []
  if (before.mattress !== after.mattress) changes.push(BED_LABELS.mattress[after.mattress].phrase)
  if (before.height !== after.height) changes.push(`base de ${after.height} mm`)
  if (before.legs !== after.legs) changes.push(BED_LABELS.legs[after.legs].phrase)
  if (after.legs === 'legs' && before.legHeight !== after.legHeight) changes.push(`patas de ${after.legHeight} mm`)
  if (after.legs === 'legs') changes.push(...describeLegStyle(before, after))
  if (before.material !== after.material) changes.push(`material ${after.material}`)
  const [a, b] = [before.drawers, after.drawers]
  if (a.side !== b.side) changes.push(BED_LABELS.drawerSide[b.side].phrase)
  if (b.side !== 'none' && a.count !== b.count) changes.push(`${b.count} ${b.count === 1 ? 'cajón' : 'cajones'} por lado`)
  if (b.side !== 'none' && a.position !== b.position) changes.push(`cajones ${BED_LABELS.drawerPosition[b.position].phrase}`)
  const [was, now] = [drawerBuild(before), drawerBuild(after)]
  if (b.side !== 'none') {
    if (was.mount !== now.mount) changes.push(BED_LABELS.drawerMount[now.mount].phrase)
    if (was.style !== now.style) changes.push(BED_LABELS.drawerStyle[now.style].phrase)
    if (was.pulls !== now.pulls) changes.push(BED_LABELS.pulls[now.pulls].phrase)
    if (was.corners !== now.corners) changes.push(BED_LABELS.drawerCorners[now.corners].phrase)
    if (now.corners === 'fingers' && was.fingers !== now.fingers) changes.push(`${now.fingers} dedos por esquina`)
  }
  if ((before.platform ?? 'panel') !== (after.platform ?? 'panel')) changes.push(BED_LABELS.platform[after.platform ?? 'panel'].phrase)
  if (!!before.lip !== !!after.lip) changes.push(after.lip ? 'con tope del colchón' : 'sin tope del colchón')
  const [h, k] = [before.headboard, after.headboard]
  if (h.style !== k.style) changes.push(BED_LABELS.headboard[k.style].phrase)
  if (k.style !== 'none' && h.height !== k.height) changes.push(`cabecera de ${k.height} mm`)
  if ((k.style === 'bookcase' || k.style === 'storage') && h.depth !== k.depth) changes.push(`cabecera de ${k.depth} mm de fondo`)
  if ((k.style === 'bookcase' || k.style === 'storage') && h.shelves !== k.shelves) changes.push(`${k.shelves} ${k.shelves === 1 ? 'repisa' : 'repisas'} en la cabecera`)
  if (k.style !== 'none' && !!h.cap !== !!k.cap) changes.push(k.cap ? 'con copete' : 'sin copete')
  if (k.style === 'daybed' && (h.arms ?? 'square') !== (k.arms ?? 'square')) changes.push(BED_LABELS.arms[k.arms ?? 'square'].phrase)
  return [...changes, ...describeAssembly(before, after), ...describeEdgeBanding(before, after)]
}
