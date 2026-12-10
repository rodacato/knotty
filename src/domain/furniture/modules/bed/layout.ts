import { maxSpan } from '../../../checks/structure/rules/deflection'
import { endAt, ref, startAt } from '../../../design/builders'
import { MATTRESSES } from '../../../design/kind'
import type { Design, FaceRef, Position } from '../../../design/schema'
import { materialById, type Catalog } from '../../../materials/catalog'
import { stiffness } from '../../../materials/grades'
import { ARM_FRONT, ARM_SLOPE, MATTRESS_LIP, MAX_SPAN, SLAT_SPAN, panelOf, supportsAcross, thicknessOf, wholeNear } from '../common'
import { HEAD_SHELF_LOAD, MATTRESS_PLAY, ONE_SHEET, backSide, drawerBuild, hasDrawers, headboardDepth, isDaybed, lipEdges, type BedPlan, type Edge } from './schema'

export interface BedSize {
  width: number
  length: number
  height: number
}

/** Outer measures from the mattress, the base and the headboard, as the furniture's width (x), height and depth (z). */
// A lip stands on the platform and a daybed's backrest beside it: each takes its thickness out of the mattress's room, so the bed grows by it.
export function bedSize(plan: BedPlan, t: number): BedSize {
  const [mw, ml] = MATTRESSES[plan.mattress]
  const lips = lipEdges(plan)
  const atEnds = lips.filter((e) => e === 'head' || e === 'foot').length
  const alongSides = lips.length - atEnds + (isDaybed(plan) ? 1 : 0)
  return {
    width: headboardDepth(plan, t) + ml + MATTRESS_PLAY + t + atEnds * t,
    length: mw + MATTRESS_PLAY + alongSides * t,
    height: Math.max(plan.height + (lips.length ? MATTRESS_LIP : 0), plan.headboard.style === 'none' ? 0 : plan.headboard.height),
  }
}

/** The bays a deep headboard's shelves go in: as few as keep each one within the span the sag check allows for what a shelf there holds. */
export function headBays(inner: number, depth: number, t: number, board: ReturnType<typeof materialById>) {
  const longest = board ? maxSpan(depth, t, HEAD_SHELF_LOAD, stiffness(board.grade, t).parallel) : MAX_SPAN
  let bays = 1
  while ((inner - (bays - 1) * t) / bays > longest) bays++
  return bays
}

export interface BuiltBed {
  design: Design
  notes: string[]
}

export type Side = 'left' | 'right'

export const SIDE_WORD = { left: 'izquierdo', right: 'derecho' } as const

/** What the plan settles once and every part of the bed reads. */
export function layoutOf(plan: BedPlan, catalog: Catalog) {
  const t = thicknessOf(catalog, plan.material)
  const size = bedSize(plan, t)
  const hd = headboardDepth(plan, t)
  const style = plan.headboard.style
  const deep = style === 'bookcase' || style === 'storage'
  const lift = plan.legs === 'legs' && !hasDrawers(plan) ? plan.legHeight : 0
  const slatted = plan.platform === 'slats'
  // A slat runs the whole width in one piece, along the sheet: only a panel has to be split.
  const split = !slatted && size.length > ONE_SHEET
  const flat = style === 'plain' || style === 'daybed'
  const headEnd: FaceRef = flat ? 'headboard.x1' : 'head-panel.x1'
  const daybed = style === 'daybed'
  const lips = lipEdges(plan)
  // The cap sits over the headboard's boards and reaches over the platform: it has to clear the lips there.
  const capFits = plan.headboard.height - t >= plan.height + (lips.length ? MATTRESS_LIP : 0)
  const capped = !!plan.headboard.cap && style !== 'none' && capFits
  // The slope of a daybed's arms comes down only as far as leaves its front whole over the lip.
  const armRoom = plan.headboard.height - (capped ? t : 0) - plan.height - (plan.lip ? MATTRESS_LIP : 0) - ARM_FRONT
  const slope = daybed && plan.headboard.arms === 'sloped' && armRoom > 0 ? { run: ARM_SLOPE.run, drop: Math.min(ARM_SLOPE.drop, armRoom) } : null
  return {
    plan,
    catalog,
    t,
    size,
    hd,
    panel: panelOf(plan.material),
    style,
    deep,
    flat,
    daybed,
    back: backSide(plan),
    /** The board at the foot: a daybed's arm, or the base's foot end. */
    foot: daybed ? 'foot-arm' : 'foot-panel',
    lips,
    capped,
    capMissed: !!plan.headboard.cap && style !== 'none' && !capFits,
    slope,
    /** Where the boards of the headboard, the arms and the backrest end: under the cap, or at the top. */
    top: ref('furniture.y1', capped ? -t : 0),
    drawers: drawerBuild(plan),
    lift,
    // The frame stands on its legs: its pieces start where they end, the platform stays where the mattress rests.
    frameY0: ref('furniture.y0', lift),
    /** Where the base starts, past the headboard. */
    headEnd,
    slatted,
    /** Where the boards around the base end at the top: under a panel, which lies over them; level with where the mattress rests around slats, which sit between them. */
    rim: (edge: Edge): Position => (slatted ? ref('furniture.y0', plan.height + (lips.includes(edge) ? MATTRESS_LIP : 0)) : ref(split ? `platform-${edge === 'right' ? 'right' : 'left'}.y0` : 'platform.y0')),
    /** How far in from the face of a side its slats' ends are: past the board that closes it, which overlay fronts push back by their own thickness. */
    inset: (side: Side) => t + (drawerBuild(plan).mount === 'overlay' && plan.drawers.count > 0 && (plan.drawers.side === 'both' || plan.drawers.side === side) ? t : 0),
    /** A slat that would run further than it can between the spine and a side gets a rail halfway. */
    runners: slatted && (size.length - 3 * t) / 2 > SLAT_SPAN,
    /** Past one sheet across, the platform goes in two halves over the spine. */
    split,
    /** On legs, a bed wider than an individual stands on a third row of them, under its spine. */
    spineLegs: lift > 0 && plan.mattress !== 'individual',
    headBays: deep && plan.headboard.shelves > 0 ? headBays(size.length - 2 * t, hd - t, t, materialById(catalog, plan.material)) : 1,
    middle: wholeNear(size.length / 2),
    /** The face of the platform a piece of that side stands under. */
    under: (side: Side): FaceRef => (slatted ? 'slat-1.y0' : split ? `platform-${side}.y0` : 'platform.y0'),
    /** The length inside the base, between its head and foot ends. */
    inner: size.width - hd - t - (flat ? 0 : deep ? 0 : t),
  }
}
export type Layout = ReturnType<typeof layoutOf>

/** The cross members of a side a middle leg stands next to: spread along the bed, never two at the same one. */
export function legRails(l: Layout): number[] {
  const rails = supportsAcross(l.inner, l.t)
  const n = Math.min(supportsAcross(l.size.width - 4 * l.t - Math.max(l.hd, l.t), 2 * l.t), rails)
  let taken = 0
  return Array.from({ length: n }, (_, i) => {
    const wanted = (i + 1) / (n + 1)
    const nearest = Array.from({ length: rails }, (_, j) => j + 1).reduce((best, j) => (Math.abs(wanted - j / (rails + 1)) < Math.abs(wanted - best / (rails + 1)) ? j : best), 1)
    return (taken = Math.max(nearest, taken + 1))
  })
}

export const faceOf = (side: Side) => (side === 'left' ? endAt(ref('furniture.z1')) : startAt(ref('furniture.z0')))
