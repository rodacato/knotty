import { CONTACT_TOLERANCE, overlap } from '../../../design/boxes'
import { makeJoint } from '../../../design/builders'
import { withFrontCuts } from '../../../design/frontCuts'
import { completeJoints, hardwareFor } from '../../../design/joints'
import { resolveGeometry, type Geometry } from '../../../design/resolve'
import type { Design, Joint, Piece } from '../../../design/schema'
import type { Catalog } from '../../../materials/catalog'
import { knockDown } from '../assembly'
import { addDrawers, wholeMillimetres } from '../common'
import { withEdges } from '../edgeBanding'
import { fingerDrawers, fingerDrawersNote, withFingerBoxes, withFingerCuts } from '../fingerJoints'
import { notchNote } from '../fronts'
import { legStyleNote, styledLegs } from '../legs'
import { layoutOf, type BuiltBed, type Layout, type Side } from './layout'
import type { BedPlan } from './schema'
import { closedSide, drawerSide } from './sides'
import { base, headboard, legs, slatNotes, trim } from './structure'

export function buildBed(plan: BedPlan, catalog: Catalog): BuiltBed {
  const l = layoutOf(plan, catalog)
  const head = headboard(l)
  const opens = (side: Side) => plan.drawers.count > 0 && (plan.drawers.side === 'both' || plan.drawers.side === side)
  const sides = (['left', 'right'] as const).map((side) => (opens(side) ? drawerSide(l, side) : { pieces: closedSide(l, side), drawers: [], fronts: [], joints: [] }))

  const shared: Design = {
    schema: 1,
    name: plan.name,
    dimensions: { width: l.size.width, height: l.size.height, depth: l.size.length },
    wallAnchored: false,
    notes: '',
    pieces: [...head.pieces, ...base(l), ...sides.flatMap((s) => s.pieces), ...trim(l), ...(l.lift > 0 ? legs(l) : [])],
    joints: sides.flatMap((s) => s.joints),
    kind: 'bed',
    mattress: plan.mattress,
  }
  const design = wholeMillimetres(shared, catalog)
  const overlay = new Map(sides.flatMap((s) => s.fronts))
  const withFront = (built: Design): Design => ({ ...built, pieces: built.pieces.map((p) => (overlay.has(p.id) ? { ...p, x: overlay.get(p.id)! } : p)) })
  const placed = addDrawers(design, sides.flatMap((s) => s.drawers), catalog, withFront)
  const done = finished(l, l.drawers.corners === 'fingers' ? withFingerBoxes(placed.design, catalog) : placed.design)
  return { design: withEdges(knockDown(done.design, plan.assembly, catalog, blockOf(l)), plan.edges), notes: [...head.notes, ...slatNotes(l), ...placed.notes, ...done.notes, ...legStyleNote(styledLegs(done.design.pieces), 'el marco')] }
}

/** The blocks a bed comes apart into: the base glued whole, and each tall board that would make it too bulky to carry (headboard, foot arm, a daybed's backrest) with its cap, and the platform with its lips (fabricacion-y-armado.md §8.4). */
function blockOf(l: Layout): (piece: Piece) => string {
  const backrest = l.daybed ? `side-${l.back}-1` : null
  return ({ id, group }) => {
    if (id === 'foot-arm' || id === 'foot-cap') return 'foot'
    // A ledger is glued to the board it runs along, and goes with it.
    if (id === backrest || id === 'back-cap' || (l.daybed && id.startsWith(`ledger-${l.back}-`))) return 'backrest'
    if (group === 'headboard') return 'headboard'
    if (id.startsWith('platform') || /^slat-\d+$/.test(id) || id.startsWith('lip-')) return 'platform'
    return 'base'
  }
}

/** What holds the slats, said outright: each ledger glued and screwed to the board it runs along (a backrest would have it nailed, as a back is), and each slat with one screw into the ledger board it covers whole, resting on the one next to the side. */
function slatSeats(l: Layout, design: Design, { boxes, thicknesses }: Geometry): Joint[] {
  const ledgers = design.pieces.filter((p) => p.id.startsWith('ledger-'))
  const screwed = (a: Piece, b: Piece, extra: Partial<Joint> = {}, count: number | null = null) =>
    makeJoint(`j-${a.id}-${b.id}`, a.id, b.id, 'butt-screw', hardwareFor(l.catalog, 'butt-screw', a, b, boxes, thicknesses).map((h) => ({ ...h, count })), extra)
  const carried = ledgers.filter((p) => p.id.endsWith('-1')).flatMap((first) => {
    const box = boxes.get(first.id)!
    const board = design.pieces.find((p) => {
      const o = boxes.get(p.id)
      return !!o && p.normal === 'z' && !p.id.startsWith('ledger-') && (Math.abs(o.z1 - box.z0) <= CONTACT_TOLERANCE || Math.abs(o.z0 - box.z1) <= CONTACT_TOLERANCE) && overlap(o, box, 'x') > CONTACT_TOLERANCE && overlap(o, box, 'y') > CONTACT_TOLERANCE
    })
    return board ? [screwed(first, board)] : []
  })
  const seats = design.pieces
    .filter((p) => /^slat-\d+$/.test(p.id))
    .flatMap((slat) => {
      const box = boxes.get(slat.id)!
      return ledgers.flatMap((board) => {
        const seat = boxes.get(board.id)!
        const across = overlap(seat, box, 'z')
        if (Math.abs(seat.y1 - box.y0) > CONTACT_TOLERANCE || overlap(seat, box, 'x') <= CONTACT_TOLERANCE || across <= CONTACT_TOLERANCE) return []
        return [screwed(slat, board, { glue: false }, across >= l.t - CONTACT_TOLERANCE ? 1 : 0)]
      })
    })
  return [...carried, ...seats]
}

/** A platform in two halves only rests on the spine, glued: each half covers half of that edge, where a screw would go in on the seam. Its screws go into the side, the ends and what crosses under it. */
function spineSeats(l: Layout, design: Design, { boxes, thicknesses }: Geometry): Joint[] {
  const spine = design.pieces.find((p) => p.id === 'spine')
  const halves = design.pieces.filter((p) => p.id === 'platform-left' || p.id === 'platform-right')
  if (!spine) return []
  return halves.map((half) => makeJoint(`j-${half.id}-spine`, half.id, spine.id, 'butt-screw', hardwareFor(l.catalog, 'butt-screw', half, spine, boxes, thicknesses).map((h) => ({ ...h, count: 0 }))))
}

/** What is cut into the drawers once they are in place: finger corners, notches and grooves; and the pulls the fronts take. */
function finished(l: Layout, built: Design): { design: Design; notes: string[] } {
  const { pulls, style, fingers } = l.drawers
  const geometry = resolveGeometry(built, l.catalog)
  if (!geometry.ok) return { design: completeJoints(built, l.catalog), notes: [] }
  const boxes = geometry.value.boxes
  const fingered = built.joints.some((u) => u.type === 'finger') ? withFingerCuts(built, boxes, fingers) : built
  const cut = withFrontCuts(fingered, boxes, () => ({ notch: pulls === 'notch', grooved: style === 'grooved' }))
  const fronts = built.pieces.filter((p) => p.role === 'drawer-front').length
  const withFingers = fingerDrawers(built)
  const notes = [...(pulls === 'notch' && fronts ? [notchNote(fronts)] : []), ...(withFingers ? [fingerDrawersNote(withFingers, fingers)] : [])]
  return { design: completeJoints({ ...cut, joints: [...cut.joints, ...slatSeats(l, cut, geometry.value), ...spineSeats(l, cut, geometry.value)], ...(pulls === 'none' || !fronts ? {} : { pulls }) }, l.catalog), notes }
}
