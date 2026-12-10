import { endAt, extent, makeJoint, makePiece, partway, ref, startAt } from '../../../design/builders'
import type { Extent, FaceRef, Joint, Piece } from '../../../design/schema'
import { ASSUMPTIONS, pocketScrewId } from '../../../assumptions'
import { backBoard, pickHardware, usableSheet } from '../../../materials/catalog'
import { splayed, styled } from '../legs'
import { LEG_APRON, LEG_INSET, LEG_LEAN, LEG_WIDTH, legLayers, supportsAcross } from '../common'
import { kickOf, type CabinetPlan } from './schema'
import { GAP, nth, runs, shift, TOP_LID, type Layout } from './layout'

/**
 * The stand of a box on legs, as the reference sideboard KC-APA-01 is built: a leg of two layers glued face to face at each corner,
 * set back from the edges; aprons between them, with pocket screws into the legs and the bottom screwed down onto them;
 * legs in between where two would stand too far apart (under a divider when one is close) and rails across, so the bottom never spans more than it can.
 * `frontSetback` is how far the box stops short of the front; `dividers`, the middle of each divider from the left, in mm.
 * `ends`: where the legs of each end stop, the floor of the column above them; a column raised over a void takes its legs up to it, with its side apron.
 */
export function legBase(plan: CabinetPlan, t: number, frontSetback: number, dividers: number[], ends: { left: FaceRef; right: FaceRef } = { left: 'bottom.y0', right: 'bottom.y0' }): { pieces: Piece[]; joints: Joint[] } {
  const { width, depth } = plan.dimensions
  const pieces: Piece[] = []
  const joints: Joint[] = []
  const board = (p: Omit<Parameters<typeof makePiece>[0], 'material'>) => pieces.push(makePiece({ material: plan.material, ...p }))
  const pocket = (a: string, b: string) => joints.push(makeJoint(`j-${a}-${b}`, a, b, 'pocket-screw', [{ hardwareId: pocketScrewId(t), count: 2 }]))
  const upTo = (face: FaceRef) => extent(ref('furniture.y0'), ref(face))
  const apronUnder = (face: FaceRef) => extent(null, ref(face), LEG_APRON)
  const apronY = apronUnder('bottom.y0')
  // A leg's inner side looks at the other row: the front ones toward the back, the back ones toward the front.
  const leg = (id: string, name: string, first: Extent, towards: 'right' | 'left', z: Extent, inner: 'start' | 'end' | null, top: FaceRef = 'bottom.y0', leans = false) => {
    const layers = legLayers(plan.material, id, name, first, towards, upTo(top), z)
    // Only the corner legs lean, out to the edges; one in between has an apron in front of it and narrows instead.
    pieces.push(...(leans ? splayed(layers, inner!) : inner ? styled(layers, plan.legStyle === 'splayed' ? 'tapered' : plan.legStyle, inner) : layers))
  }
  const lean = plan.legStyle === 'splayed' ? LEG_LEAN : 0
  const [frontEdge, backEdge] = [ref('furniture.z1', -frontSetback - LEG_INSET), ref('furniture.z0', LEG_INSET)]
  const frontZ = extent(null, shift(frontEdge, lean), LEG_WIDTH + lean)
  const backZ = extent(shift(backEdge, -lean), null, LEG_WIDTH + lean)
  leg('leg-front-left', 'Pata delantera izquierda', startAt(ref('furniture.x0', LEG_INSET)), 'right', frontZ, 'start', ends.left, lean > 0)
  leg('leg-front-right', 'Pata delantera derecha', endAt(ref('furniture.x1', -LEG_INSET)), 'left', frontZ, 'start', ends.right, lean > 0)
  leg('leg-back-left', 'Pata trasera izquierda', startAt(ref('furniture.x0', LEG_INSET)), 'right', backZ, 'end', ends.left, lean > 0)
  leg('leg-back-right', 'Pata trasera derecha', endAt(ref('furniture.x1', -LEG_INSET)), 'left', backZ, 'end', ends.right, lean > 0)
  board({ id: 'apron-front', name: 'Faldón del frente', role: 'apron', normal: 'z', x: extent(ref('leg-front-left-2.x1'), ref('leg-front-right-2.x0')), y: apronY, z: endAt(frontEdge) })
  board({ id: 'apron-back', name: 'Faldón de atrás', role: 'apron', normal: 'z', x: extent(ref('leg-back-left-2.x1'), ref('leg-back-right-2.x0')), y: apronY, z: startAt(backEdge) })
  board({ id: 'apron-left', name: 'Faldón izquierdo', role: 'apron', normal: 'x', x: startAt(ref('leg-front-left-1.x0')), y: apronUnder(ends.left), z: extent(ref('leg-back-left-1.z1'), ref('leg-front-left-1.z0')) })
  board({ id: 'apron-right', name: 'Faldón derecho', role: 'apron', normal: 'x', x: endAt(ref('leg-front-right-1.x1')), y: apronUnder(ends.right), z: extent(ref('leg-back-right-1.z1'), ref('leg-front-right-1.z0')) })
  for (const [apron, a, b] of [['apron-front', 'leg-front-left-2', 'leg-front-right-2'], ['apron-back', 'leg-back-left-2', 'leg-back-right-2'], ['apron-left', 'leg-front-left-1', 'leg-back-left-1'], ['apron-right', 'leg-front-right-1', 'leg-back-right-1']]) {
    pocket(apron, a)
    pocket(apron, b)
  }

  // Legs in between, by the widest gap the reference allows between two; under the nearest dividers when that keeps every gap within it.
  const [left, right] = [LEG_INSET + 2 * t, width - LEG_INSET - 2 * t]
  const n = supportsAcross(right - left, 2 * t, ASSUMPTIONS.legs.maxSpan)
  const even = Array.from({ length: n }, (_, k) => left + ((k + 1) / (n + 1)) * (right - left))
  const nearest = even.map((c) => dividers.reduce<number | null>((best, d) => (best === null || Math.abs(d - c) < Math.abs(best - c) ? d : best), null))
  const fits = (centers: number[]) => {
    const edges = [left, ...centers.flatMap((c) => [c - t, c + t]), right]
    return new Set(centers).size === centers.length && edges.every((e, i) => i % 2 === 1 || (edges[i + 1] - e > 0 && edges[i + 1] - e <= ASSUMPTIONS.legs.maxSpan))
  }
  const underDividers = n > 0 && nearest.every((d) => d !== null) && fits(nearest as number[])
  // Between the aprons, a leg at the front and one at the back; on a shallow box, one that fills the gap.
  const room = depth - frontSetback - 2 * LEG_INSET - 2 * t
  const rows: [string, string, Extent, 'start' | 'end' | null][] =
    room > 2 * LEG_WIDTH
      ? [
          ['front', 'del frente', extent(null, ref('apron-front.z0'), LEG_WIDTH), 'start'],
          ['back', 'de atrás', extent(ref('apron-back.z1'), null, LEG_WIDTH), 'end'],
        ]
      : [['', '', extent(ref('apron-back.z1'), ref('apron-front.z0')), null]]
  const middles = even.map((c, k) => {
    const center = underDividers ? (nearest[k] as number) : c
    const first = underDividers ? startAt(ref(`div-${dividers.indexOf(center) + 1}.x0`, t / 2 - t)) : startAt(partway('leg-front-left-2.x1', 'leg-front-right-2.x0', (k + 1) / (n + 1), -t))
    const ids = rows.map(([row, words, z, inner]) => {
      const id = `leg-middle-${k + 1}${row ? `-${row}` : ''}`
      leg(id, `Pata intermedia ${n > 1 ? `${k + 1} ` : ''}${words}`.trim(), first, 'right', z, inner)
      return id
    })
    return { center, id: ids[0] }
  })

  // Rails across every so often between legs: the bottom rests on them and never spans more than a shelf can.
  const bays: [number, FaceRef][] = [[left, 'leg-front-left-2.x1'], ...middles.flatMap(({ center, id }): [number, FaceRef][] => [[center - t, `${id}-1.x0`], [center + t, `${id}-2.x1`]]), [right, 'leg-front-right-2.x0']]
  let rail = 0
  for (let i = 0; i < bays.length; i += 2) {
    const [[from, a], [to, b]] = [bays[i], bays[i + 1]]
    const count = supportsAcross(to - from, t)
    for (let k = 1; k <= count; k++) {
      rail++
      board({ id: `leg-rail-${rail}`, name: `Travesaño ${rail} de la base`, role: 'divider', normal: 'x', x: startAt(partway(a, b, k / (count + 1), -t / 2)), y: apronY, z: extent(ref('apron-back.z1'), ref('apron-front.z0')) })
    }
  }
  return { pieces, joints }
}

/** Whether the back of the whole box comes out of one sheet, lying or standing. */
function backFitsSheet({ plan, catalog, onLegs }: Layout) {
  const sheet = usableSheet(catalog, backBoard(catalog))
  const [long, short] = [plan.dimensions.width, plan.dimensions.height - (onLegs ? plan.legHeight : 0)].sort((a, b) => b - a)
  return long <= sheet.length && short <= sheet.width
}

/** The back: one board, or one per column when a column stops short or the one board is larger than a sheet, as tall as what it builds and meeting at the middle of each divider; with backs by cell, none here. */
function backs(l: Layout): Piece[] {
  const { plan, n, meet } = l
  if (l.build.back !== 'nailed' || l.cellBacks) return []
  const board = { role: 'back' as const, material: backBoard(l.catalog).id, normal: 'z' as const, z: startAt(ref('furniture.z0')) }
  if (!l.voids && (n === 1 || backFitsSheet(l))) return [makePiece({ ...board, id: 'back', name: 'Trasera', x: extent(ref('furniture.x0'), ref('furniture.x1')), y: extent(l.boxFloor, ref('furniture.y1')) })]
  return plan.columns.map((_, i) =>
    makePiece({
      ...board,
      id: nth('back', i),
      name: `Trasera de la columna ${i + 1}`,
      x: extent(i === 0 ? ref('furniture.x0') : ref(`div-${i}.x0`, meet), i === n - 1 ? ref('furniture.x1') : ref(`div-${i + 1}.x0`, meet)),
      y: extent(l.floorLevel(i), l.toTop[i] ? ref('furniture.y1') : ref(`${l.roofBoard(i)}.y1`)),
    }),
  )
}

/** The box: back, sides, kick, floor and top; the last three in stretches when a column stops short. */
export function carcass(l: Layout): Piece[] {
  const { plan, panel, n, t, depth } = l
  const kick = (first: number, last: number, k: number) =>
    makePiece({ id: nth('kick', k), name: 'Zoclo', role: 'kick', material: plan.material, normal: 'z', x: l.floorSpan(first, last), y: extent(ref('furniture.y0'), null, kickOf(plan).height), z: endAt(ref('furniture.z1', -(l.overlays ? t : 0) - kickOf(plan).setback)) })
  // Under a lid the top is the strip the lid hinges on, at the back; the lid takes the rest, out to the face of the fronts.
  const topZ = l.lidded ? extent(ref(l.backFace), null, ASSUMPTIONS.lids.strip) : depth()
  const topName = (name: string) => (l.lidded ? { name: 'Tira fija de la tapa', edges: [] } : { name })
  const top = (first: number, last: number, k: number) =>
    l.over
      ? // Over the walls of its stretch, out to their far faces.
        panel({ id: nth('top', k), ...topName('Cubierta'), role: 'top', normal: 'y', x: extent(first === 0 ? ref('furniture.x0') : ref(`div-${first}.x0`), last === n - 1 ? ref('furniture.x1') : ref(`div-${last + 1}.x1`)), y: endAt(ref('furniture.y1')), z: topZ })
      : panel({ id: nth('top', k), ...topName('Techo'), role: 'top', normal: 'y', x: l.between(first, last), y: endAt(ref('furniture.y1')), z: topZ })
  const lid = makePiece({
    id: TOP_LID,
    name: 'Tapa abatible',
    role: 'door',
    material: plan.material,
    normal: 'y',
    x: l.over ? extent(ref('furniture.x0'), ref('furniture.x1')) : extent(ref('side-left.x1', GAP), ref('side-right.x0', -GAP)),
    y: endAt(ref('furniture.y1')),
    z: extent(ref('top.z1'), l.build.doors === 'overlay' ? ref('furniture.z1') : l.front),
    edges: ['front', 'left', 'right'],
  })
  return [
    ...backs(l),
    panel({ id: 'side-left', name: 'Lateral izquierdo', role: 'side', normal: 'x', x: startAt(ref('furniture.x0')), y: extent(l.floorLevel(0), l.sideRoof(0)), z: depth() }),
    panel({ id: 'side-right', name: 'Lateral derecho', role: 'side', normal: 'x', x: endAt(ref('furniture.x1')), y: extent(l.floorLevel(n - 1), l.sideRoof(n - 1)), z: depth() }),
    ...(plan.base === 'kick' ? runs(l.onFloor).map(([first, last], k) => kick(first, last, k)) : []),
    ...runs(l.onFloor).map(([first, last], k) =>
      panel({ id: nth('bottom', k), name: 'Piso', role: 'bottom', normal: 'y', x: l.floorSpan(first, last), y: startAt(plan.base === 'kick' ? ref('kick.y1') : ref('furniture.y0', l.onLegs ? plan.legHeight : 0)), z: depth(), load: 'medium' }),
    ),
    ...runs(l.toTop).map(([first, last], k) => top(first, last, k)),
    ...(l.lidded ? [lid] : []),
  ]
}

/** A lid's hinge on the board that stays fixed: one piano hinge, and as many stays as its weight asks for. */
export function lidHinge(l: Layout, lid: string, fixed: string): Joint {
  const [hinge, stay] = [pickHardware(l.catalog, 'piano-hinge'), pickHardware(l.catalog, 'lid-stay')]
  return makeJoint(`j-${lid}`, lid, fixed, 'lid-hinge', [...(hinge ? [{ hardwareId: hinge.id, count: 1 }] : []), ...(stay ? [{ hardwareId: stay.id, count: null }] : [])])
}

/** What the top is joined with beyond its screws: the hinge of a lid, or the two outer corners of a top with fingers, where the sides go through it and overlap it by its thickness. */
export function topJoints(l: Layout): Joint[] {
  if (l.lidded) return [lidHinge(l, TOP_LID, 'top')]
  if (!l.fingered) return []
  return runs(l.toTop).flatMap(([first, last], k) =>
    ([['side-left', first === 0], ['side-right', last === l.n - 1]] as const).flatMap(([side, reaches]) => (reaches ? [makeJoint(`j-${nth('top', k)}-${side}`, side, nth('top', k), 'finger', [], { depth: l.t })] : [])),
  )
}

export function dividers(l: Layout): Piece[] {
  const { onFloor, toTop, over, voidShare } = l
  return l.columnEdges.slice(0, -1).map((share, i) => {
    // Beside a column that reaches the floor it stands on the bottom; between two that stop short, it starts at the lower of their floors.
    const from = onFloor[i] || onFloor[i + 1] ? ref('bottom.y1') : ref(`${l.floorBoard(voidShare(i, 'lo') <= voidShare(i + 1, 'lo') ? i : i + 1)}.y0`)
    const to = toTop[i] && toTop[i + 1] ? ref('top.y0') : toTop[i] || toTop[i + 1] ? (over ? ref('top.y0') : ref('furniture.y1')) : ref(`${l.roofBoard(voidShare(i, 'hi') <= voidShare(i + 1, 'hi') ? i : i + 1)}.y1`)
    return l.panel({ id: `div-${i + 1}`, name: `Divisor ${i + 1}`, role: 'divider', normal: 'x', x: startAt(partway('side-left.x1', 'side-right.x0', share, -l.half)), y: extent(from, to), z: l.depth() })
  })
}
