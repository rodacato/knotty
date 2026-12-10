import { extent, ref } from '../../../design/builders'
import type { FaceRef, Piece, Position } from '../../../design/schema'
import type { Catalog } from '../../../materials/catalog'
import { panelOf, TALL_DOOR, thicknessOf } from '../common'
import { builtRange, hasOverlays, leafCells, shares, toppedByLid, type CabinetPlan, type PlanCell } from './schema'

export const GAP = 2
export const TOP_LID = 'top-lid'
export const SHELF_SETBACK = 5
/** The rail a wall cabinet hangs from: the screws into the wall go through it, not through the thin back. */
export const HANGING_RAIL = 80
export const TALL_DOOR_NOTE = `Una puerta de más de ${TALL_DOOR / 10} cm de alto se puede arquear: dale el mismo acabado y las mismas manos por las dos caras y los cantos.`

/** The runs of consecutive columns or cells that are flagged, as [first, last]. */
export const runs = (flags: boolean[]) => flags.reduce<[number, number][]>((list, on, i) => (!on ? list : i > 0 && flags[i - 1] ? [...list.slice(0, -1), [list[list.length - 1][0], i]] : [...list, [i, i]]), [])
/** The id of the k-th board of a kind: the first keeps the plain name, so what refers to it still does. */
export const nth = (id: string, k: number) => (k === 0 ? id : `${id}-${k + 1}`)

export const pieceOf = (face: FaceRef) => face.split('.')[0]
/** The same reference, moved along its axis. */
export const shift = (position: Position, delta: number): Position => (position.type === 'ref' ? { ...position, offset: position.offset + delta } : position.type === 'mm' ? { ...position, mm: position.mm + delta } : { ...position, offset: position.offset + delta })

/** With backs by cell, the first is the `back` every part of the carcass stands in front of. */
export const firstBackNamed = (pieces: Piece[]): Piece[] => {
  if (pieces.some((p) => p.id === 'back')) return pieces
  const first = pieces.find((p) => p.role === 'back')
  return pieces.map((p) => (p === first ? { ...p, id: 'back' } : p))
}

/** What the plan settles once and every part of the cabinet reads. */
export function layoutOf(plan: CabinetPlan, catalog: Catalog) {
  const build = plan.construction
  const t = thicknessOf(catalog, plan.material)
  const cells = leafCells(plan.columns)
  const overlays = hasOverlays(plan)
  // Overlay fronts sit in front of the carcass, so the carcass stops one thickness short of the front.
  const front: Position = overlays ? ref('furniture.z1', -t) : ref('furniture.z1')
  const hasBack = (cell: PlanCell) => cell.back ?? build.back === 'nailed'
  // Some cell goes against the furniture's choice: each run of cells with a back gets its own, and the first is the one the carcass stands in front of.
  const cellBacks = cells.some((c) => c.content !== 'void' && hasBack(c) !== (build.back === 'nailed'))
  const backed = cells.some((c) => c.content !== 'void' && hasBack(c))
  const backFace: FaceRef = (cellBacks ? backed : build.back === 'nailed') ? 'back.z1' : 'furniture.z0'
  const onLegs = plan.base === 'legs'
  // On legs the box starts where they end: the sides and the back stand on the bottom's level, not on the floor.
  const boxFloor = onLegs ? ref('bottom.y0') : ref('furniture.y0')
  const over = build.top !== 'between'
  /** The outer sides run up through the top, and the corners where they meet it are cut as fingers. */
  const fingered = build.top === 'fingers'

  // A column with a void stops short of the floor or of the top: the fixed shelf next to the void is its own floor or roof, and what ran from side to side comes in stretches.
  const n = plan.columns.length
  const ranges = plan.columns.map(builtRange)
  const onFloor = ranges.map((r) => r.lo === 0)
  const toTop = ranges.map((r) => r.hi === r.last)
  const floorBoard = (i: number) => `c${i + 1}-sep-${ranges[i].lo}`
  const roofBoard = (i: number) => `c${i + 1}-sep-${ranges[i].hi + 1}`
  const leftWall = (i: number) => (i === 0 ? 'side-left' : `div-${i}`)
  const rightWall = (i: number) => (i === n - 1 ? 'side-right' : `div-${i + 1}`)
  const roofLevel = (i: number): Position => (toTop[i] ? (over ? ref('top.y0') : ref('furniture.y1')) : ref(`${roofBoard(i)}.y1`))
  return {
    plan,
    catalog,
    build,
    t,
    half: t / 2,
    /** On a board two fronts share, from its first face: where the front before it ends and where the one after it starts, each on a whole millimetre and never closer than the gap. */
    seam: { before: Math.floor(t / 2 - GAP / 2), after: Math.ceil(t / 2 + GAP / 2) },
    /** Where two backs meet on a board they share, from its first face. */
    meet: Math.floor(t / 2),
    overlays,
    front,
    hasBack,
    cellBacks,
    backFace,
    depth: () => extent(ref(backFace), front),
    panel: panelOf(plan.material),
    onLegs,
    boxFloor,
    over,
    fingered,
    /** The top is a lid over the chests under it: only a strip of it stays fixed at the back. */
    lidded: toppedByLid(plan),
    n,
    ranges,
    onFloor,
    toTop,
    voids: onFloor.includes(false) || toTop.includes(false),
    floorBoard,
    roofBoard,
    floorLevel: (i: number): Position => (onFloor[i] ? boxFloor : ref(`${floorBoard(i)}.y0`)),
    roofLevel,
    /** Where a side stops: with fingers it runs up through the top. */
    sideRoof: (i: number): Position => (fingered && toTop[i] ? ref('furniture.y1') : roofLevel(i)),
    between: (first: number, last: number) => extent(ref(`${leftWall(first)}.x1`), ref(`${rightWall(last)}.x0`)),
    /** A stretch of floor goes between the sides, and under the divider that ends it: that divider stands on it like the others. */
    floorSpan: (first: number, last: number) => extent(first === 0 ? ref('side-left.x1') : ref(`div-${first}.x0`), last === n - 1 ? ref('side-right.x0') : ref(`div-${last + 1}.x1`)),
    voidShare: (i: number, end: 'lo' | 'hi') => plan.columns[i].cells[end === 'lo' ? 0 : ranges[i].last].height / (plan.columns[i].cells.reduce((s, c) => s + c.height, 0) || 1),
    /** Where each column ends, as a share of the width between the sides. */
    columnEdges: shares(plan.columns.map((c) => c.width)),
  }
}
export type Layout = ReturnType<typeof layoutOf>
