import { pocketScrewId } from '../../../assumptions'
import { endAt, extent, makeJoint, partway, ref, startAt } from '../../../design/builders'
import type { Extent, FaceRef, Joint, Piece } from '../../../design/schema'
import { FRONT_GAP } from '../../../editing/operations/drawer'
import { backBoard } from '../../../materials/catalog'
import { KICK_HEIGHT, LEDGER, MAX_SPAN, SLAT_RAIL, supportsAcross, wholeNear, type AddDrawer } from '../common'
import { SIDE_WORD, faceOf, legRails, type Layout, type Side } from './layout'
import { MIN_CLOSED_STRETCH, WIDEST_DRAWER } from './schema'

/** A rail under the slats, between the boards that close it at each end: `drop` under their lower face, or from the rim of the base down. */
const slatRail = (l: Layout, side: Side, id: string, name: string, from: FaceRef, to: FaceRef, z: Extent, y: Extent = extent(null, ref(l.under(side)), SLAT_RAIL)): Piece =>
  l.panel({ id, name, role: 'brace', normal: 'z', x: extent(ref(from), ref(to)), y, z, grain: 'length', edges: [] })

/** The rail halfway between the spine and the outer board of a side, in a stretch of a wide bed. */
const slatRunner = (l: Layout, side: Side, stretch: string, from: FaceRef, to: FaceRef, outer: FaceRef): Piece[] =>
  l.runners ? [slatRail(l, side, `slat-runner-${stretch}`, `Larguero intermedio ${SIDE_WORD[side]} ${stretch.replace(/^(left|right)-?/, '')}`.trim(), from, to, startAt(partway(side === 'left' ? 'spine.z1' : 'spine.z0', outer, 0.5, -l.t / 2)))] : []

/** The ledger the slats' ends rest on, along the inner face of the board that closes a stretch of a side: boards face to face, and one more where that board stands further out than the slats reach. */
function ledger(l: Layout, side: Side, stretch: string, from: FaceRef, to: FaceRef, outer: FaceRef, setOut = 0): Piece[] {
  if (!l.slatted) return []
  const layers = LEDGER.layers + Math.round(setOut / l.t)
  return Array.from({ length: layers }, (_, k) =>
    slatRail(l, side, `ledger-${stretch}-${k + 1}`, `Listón ${SIDE_WORD[side]} ${stretch.replace(/^(left|right)-?/, '')} (capa ${k + 1})`.replace('  ', ' '), from, to, side === 'left' ? endAt(ref(outer, -k * l.t)) : startAt(ref(outer, k * l.t)), extent(null, ref(l.under(side)), LEDGER.height)),
  )
}

/** Cross members over a closed stretch of a side, so the platform never spans more than it can; under slats, the ledger between them too, and on a wide bed the runners. */
function crossMembers(l: Layout, side: Side, [from, to]: [number, number], span: number, ends: [FaceRef, FaceRef]): Piece[] {
  const { t } = l
  const count = supportsAcross(to - from, t)
  const outer: FaceRef = side === 'left' ? `side-${side}-${span}.z0` : `side-${side}-${span}.z1`
  const z = side === 'left' ? extent(ref('spine.z1'), ref(outer)) : extent(ref(outer), ref('spine.z0'))
  const id = (k: number) => `rail-${side}-${span}-${k}`
  const faces: FaceRef[] = [ends[0], ...Array.from({ length: count }, (_, i) => [`${id(i + 1)}.x0`, `${id(i + 1)}.x1`] as FaceRef[]).flat(), ends[1]]
  return [
    ...Array.from({ length: count }, (_, i) => i + 1).map((k) =>
      l.panel({ id: id(k), name: `Travesaño ${SIDE_WORD[side]} ${span}.${k}`, role: 'divider', normal: 'x', x: startAt(ref(l.headEnd, wholeNear(from + ((to - from) * k) / (count + 1) - t / 2))), y: extent(l.frameY0, ref(l.under(side))), z }),
    ),
    ...Array.from({ length: count + 1 }, (_, i) => {
      const stretch = `${side}-${span}-${i + 1}`
      // A leg takes the face of the side where it stands: the ledger starts past it.
      const leg = l.lift > 0 ? legRails(l).indexOf(i) : -1
      const from: FaceRef = l.lift === 0 ? faces[2 * i] : i === 0 ? `leg-head-${side}-2.x1` : leg >= 0 ? `leg-middle-${side}-${leg + 1}-2.x1` : faces[2 * i]
      const to: FaceRef = l.lift > 0 && i === count ? `leg-foot-${side}-2.x0` : faces[2 * i + 1]
      return [...ledger(l, side, stretch, from, to, outer, l.inset(side) - l.t), ...slatRunner(l, side, stretch, faces[2 * i], faces[2 * i + 1], outer)]
    }).flat(),
  ]
}

/** A side with no drawers: one closed rail, head to foot. */
export function closedSide(l: Layout, side: Side): Piece[] {
  // A daybed's backrest is this side, up to the arms: a board joined to the arms and the platform, which squares the base like a back.
  const backrest = l.daybed && side === l.back
  const rail = backrest
    ? l.panel({ id: `side-${side}-1`, name: 'Respaldo', role: 'back', normal: 'z', z: faceOf(side), x: extent(ref(l.headEnd), ref(`${l.foot}.x0`)), y: extent(ref('furniture.y0'), l.top), grain: 'length' })
    : l.panel({ id: `side-${side}-1`, name: `Costado ${SIDE_WORD[side]}`, role: 'side', normal: 'z', z: faceOf(side), x: extent(ref(l.headEnd), ref(`${l.foot}.x0`)), y: extent(l.frameY0, l.rim(side)), grain: 'length' })
  return [rail, ...crossMembers(l, side, [0, l.inner], 1, [l.headEnd, `${l.foot}.x0`])]
}

/** A side with drawers: each one between dividers over its own kick, and a closed rail over whatever length they leave free. */
export function drawerSide(l: Layout, side: Side): { pieces: Piece[]; drawers: AddDrawer[]; fronts: [string, Extent][]; joints: Joint[] } {
  const { plan, panel, t, headEnd, inner } = l
  const label = SIDE_WORD[side]
  const faceZ = faceOf(side)
  // Overlay fronts cover the dividers: dividers and kicks stand back a board, and a closed rail runs over the divider next to it.
  const back = l.drawers.mount === 'overlay' ? t : 0
  const setBack = side === 'left' ? endAt(ref('furniture.z1', -back)) : startAt(ref('furniture.z0', back))
  const pieces: Piece[] = []
  const drawers: AddDrawer[] = []
  // An overlay front reaches the middle of a divider it shares with the next drawer; at a rail or an end it stays inside the opening.
  const fronts: [string, Extent][] = []
  const n = plan.drawers.count
  const full = (inner - (n - 1) * t) / n
  // Drawers a little wider than the span fill the side instead of leaving a sliver; the platform still holds over them.
  const width = full <= WIDEST_DRAWER ? full : MAX_SPAN
  const group = n * width + (n - 1) * t
  const rest = inner - group
  // Where the drawers gather: the free length goes to the other end, closed by a rail.
  // Centered, the free length splits in two; if each half would be a sliver, the drawers gather at the head instead.
  const centered = plan.drawers.position === 'center' && rest / 2 - t >= MIN_CLOSED_STRETCH
  const before = plan.drawers.position === 'foot' ? rest : centered ? rest / 2 : 0
  /** Where the divider after the k-th drawer starts, from the head end: on a whole millimetre, so every drawer's opening is one. */
  const dividerStart = (k: number) => wholeNear(before + k * width + (k - 1) * t)
  let dividers = 0
  // Over the drawers the slats rest on one rail from end to end, with its ledger: the dividers between two drawers stop under it and are screwed up into it.
  const rail = `slat-rail-${side}`
  const under: string[] = []
  const addDivider = (id: string, at: number, low = false) => {
    if (low) under.push(id)
    pieces.push(panel({ id, name: `Divisor ${label} ${dividers + 1}`, role: 'divider', normal: 'x', x: startAt(ref(headEnd, at)), y: extent(ref('furniture.y0'), low ? ref(`${rail}.y0`) : ref(l.under(side))), z: side === 'left' ? extent(ref('spine.z1'), ref('furniture.z1', -back)) : extent(ref('furniture.z0', back), ref('spine.z0')) }))
  }
  const closedSpans: [FaceRef, FaceRef, number, number][] = []
  let left: FaceRef = headEnd
  if (before > 1) {
    addDivider(`div-${side}-0`, dividerStart(0))
    closedSpans.push([headEnd, `div-${side}-0.${back ? 'x1' : 'x0'}`, 0, dividerStart(0)])
    left = `div-${side}-0.x1`
  }
  // The stretch the drawers take, between the boards at its two ends.
  const run: [FaceRef, FaceRef] = [left, left]
  for (let k = 1; k <= n; k++) {
    const last = k === n
    const reachesFoot = last && rest - before <= 1
    let right: FaceRef = `${l.foot}.x0`
    if (!reachesFoot) {
      const id = `div-${side}-${k}`
      addDivider(id, dividerStart(k), l.slatted && !last)
      right = `${id}.x0`
      if (last) closedSpans.push([`${id}.${back ? 'x0' : 'x1'}`, `${l.foot}.x0`, dividerStart(n) + t, inner])
    }
    dividers++
    run[1] = right
    const bay = `${side}-${k}`
    pieces.push(panel({ id: `kick-${bay}`, name: `Zoclo ${label} ${k}`, role: 'kick', normal: 'z', z: setBack, x: extent(ref(left), ref(right)), y: extent(ref('furniture.y0'), null, KICK_HEIGHT.bed), grain: 'length' }))
    drawers.push({
      op: 'addDrawer',
      group: `drawer-${side}-${k}`,
      name: `Cajón ${label} ${k}`,
      left,
      right,
      bottom: `kick-${bay}.y1`,
      // Slats need a board under their ends where a panel would span from divider to divider: the drawer opens under that rail.
      top: l.slatted ? `${rail}.y0` : l.under(side),
      front: side === 'left' ? 'furniture.z1' : 'furniture.z0',
      back: side === 'left' ? 'spine.z1' : 'spine.z0',
      material: plan.material,
      bottomMaterial: backBoard(l.catalog).id,
    })
    if (back) {
      const seam = (divider: number, sign: 1 | -1) => ref(`div-${side}-${divider}.x0`, sign === 1 ? Math.ceil(t / 2 + FRONT_GAP / 2) : Math.floor(t / 2 - FRONT_GAP / 2))
      fronts.push([`drawer-${side}-${k}-front`, extent(k > 1 ? seam(k - 1, 1) : ref(left, FRONT_GAP), k < n ? seam(k, -1) : ref(right, -FRONT_GAP))])
    }
    left = right === `${l.foot}.x0` ? left : `div-${side}-${k}.x1`
  }
  closedSpans.forEach(([from, to, start, end], i) => {
    pieces.push(panel({ id: `side-${side}-${i + 1}`, name: `Costado ${label} ${i + 1}`, role: 'side', normal: 'z', z: faceZ, x: extent(ref(from), ref(to)), y: extent(ref('furniture.y0'), l.rim(side)), grain: 'length' }))
    // An overlay rail runs over the divider next to it; what goes under the platform stops at the divider's near face.
    const inside = (face: FaceRef, near: 'x0' | 'x1'): FaceRef => (face.startsWith('div-') ? `${face.split('.')[0]}.${near}` : face)
    pieces.push(...crossMembers(l, side, [start, end], i + 1, [inside(from, 'x1'), inside(to, 'x0')]))
  })
  if (!l.slatted) return { pieces, drawers, fronts, joints: [] }
  const railFace: FaceRef = side === 'left' ? `${rail}.z0` : `${rail}.z1`
  const [from, to] = run
  const runner = slatRunner(l, side, side, from, to, railFace)
  pieces.push(slatRail(l, side, rail, `Larguero ${label}`, from, to, setBack, extent(ref(l.under(side), -SLAT_RAIL), l.rim(side))), ...ledger(l, side, side, from, to, railFace), ...runner)
  const joints = under.flatMap((divider) => [rail, ...runner.map((p) => p.id)].map((over) => makeJoint(`j-${divider}-${over}`, divider, over, 'pocket-screw', [{ hardwareId: pocketScrewId(t), count: 2 }])))
  return { pieces, drawers, fronts, joints }
}
