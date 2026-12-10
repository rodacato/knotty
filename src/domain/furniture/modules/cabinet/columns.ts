import { endAt, extent, makeJoint, makePiece, partway, ref, startAt } from '../../../design/builders'
import type { Extent, FaceRef, Joint, Piece, Position, Rod } from '../../../design/schema'
import { ASSUMPTIONS } from '../../../assumptions'
import type { Track } from '../../../design/frontCuts'
import { backBoard, hingeFor, pickHardware } from '../../../materials/catalog'
import type { CablePass } from '../cablePass'
import type { AddDrawer } from '../common'
import { choiceIn, doorsIn, hangs, passesCables, shares, slidBehind, type builtRange, type CabinetConstruction, type CellChoices, type PlanCell, type PlanColumn } from './schema'
import { GAP, pieceOf, runs, SHELF_SETBACK, shift, type Layout } from './layout'
import { lidHinge } from './carcass'

type Box = { x: Extent; y: Extent }
type Bounds = Pick<AddDrawer, 'left' | 'right' | 'bottom' | 'top'>

/** A drawer a cell asks for, before it has its number. */
interface AskedDrawer {
  /** Where its cell is: column, cell, and on through the columns of a split cell. */
  cell: number[]
  choices: CellChoices
  bounds: Bounds
  overlay: Box
}

/** What the cells of the grid put in the box. */
export interface Filling {
  pieces: Piece[]
  joints: Joint[]
  /** Overlay doors are found by contact, which picks the nearest upright: the hinge side has to be said once the pieces exist. */
  hung: { door: string; upright: string }[]
  rods: Rod[]
  cables: CablePass[]
  drawers: AskedDrawer[]
  /** What each door's cell chose on its own, by the door's id. */
  choices: [string, CellChoices][]
  tracks: Track[]
}
type Fronts = Pick<Filling, 'pieces' | 'joints' | 'hung'> & { tracks?: Track[] }

/** One opening of a column: the faces around it, and the box a front takes over it or inside it. */
interface Opening extends Bounds {
  id: string
  /** For names: which column and which cell, when there is more than one. */
  label: string
  overlay: Box
  inset: Box
  /** One leaf hangs on the outer edge or the inner one, by which half of the furniture its column is in; a column in the middle hangs on the left. */
  hangsLeft: boolean
  /** Where its column's boards stop at the front. */
  front: Position
}

function shelvesOf(l: Layout, cell: PlanCell, o: Opening): Piece[] {
  const behindDoor = cell.content === 'door'
  const shelves = (cell.content === 'open' || behindDoor) && !hangs(cell) ? (cell.shelves ?? 0) : 0
  return Array.from({ length: shelves }, (_, i) => i + 1).map((k) =>
    l.panel({
      id: `${o.id}-shelf-${k}`, name: `Repisa ${k}${o.label}`, role: 'shelf', normal: 'y',
      x: extent(ref(o.left, l.build.shelves === 'movable' ? ASSUMPTIONS.shelfClearance : 0), ref(o.right, l.build.shelves === 'movable' ? -ASSUMPTIONS.shelfClearance : 0)),
      y: startAt(partway(o.bottom, o.top, k / (shelves + 1), -l.half)),
      // Behind a door the shelf stops short of it: an overlay door is in front of the carcass, an inset one inside it, sliding ones further in, on their tracks.
      z: extent(ref(l.backFace), behindDoor ? shift(o.front, -doorRoom(l, cell) - SHELF_SETBACK) : o.front),
      load: 'medium', support: l.build.shelves === 'movable' ? 'movable' : 'fixed',
    }),
  )
}

const leavesOf = (cell: PlanCell) => Math.min(cell.doors ?? 1, 2)
/** Where the back face of the k-th sliding leaf is, counted from the front: each leaf on its own track. */
const trackDepth = (l: Layout, k: number) => ASSUMPTIONS.sliding.lip + k * (l.t + ASSUMPTIONS.sliding.between) + l.t
/** How much of the depth of a cell its doors take, from the front of the carcass in. */
const doorRoom = (l: Layout, cell: PlanCell) => (doorsIn(l.build, cell) === 'inset' ? l.t : doorsIn(l.build, cell) === 'sliding' ? trackDepth(l, leavesOf(cell) - 1) : 0)

/** Sliding leaves, with the grooves they run in: two overlap where they meet, the left one behind; one covers half of the opening and slides over the other half. */
function slidingDoors(l: Layout, o: Opening, leaves: number, front = l.front): Fronts {
  const { overlap, engagement, liftClearance, sideClearance } = ASSUMPTIONS.sliding
  const into = l.t * engagement
  // A leaf rests on the bottom of the lower groove and stays whole: what is left of a millimetre stays out of the upper one.
  const up = Math.floor(2 * into) - into - liftClearance
  const toMiddle = extent(ref(o.left, sideClearance), partway(o.left, o.right, 0.5, overlap / 2))
  const fromMiddle = extent(partway(o.left, o.right, 0.5, -overlap / 2), ref(o.right, -sideClearance))
  const doors =
    leaves === 1
      ? [{ id: `${o.id}-door`, name: `Puerta corrediza${o.label}`, x: o.hangsLeft ? toMiddle : fromMiddle, track: 0 }]
      : [
          { id: `${o.id}-door-left`, name: `Puerta corrediza izquierda${o.label}`, x: toMiddle, track: 1 },
          { id: `${o.id}-door-right`, name: `Puerta corrediza derecha${o.label}`, x: fromMiddle, track: 0 },
        ]
  return {
    pieces: doors.map((d) =>
      makePiece({ id: d.id, name: d.name, role: 'door', material: l.plan.material, normal: 'z', x: d.x, y: extent(ref(o.bottom, -into), ref(o.top, up)), z: endAt(shift(front, l.t - trackDepth(l, d.track))), edges: ['front', 'back', 'left', 'right', 'top', 'bottom'] }),
    ),
    joints: doors.flatMap((d) => ([['bottom', o.bottom], ['top', o.top]] as const).map(([end, face]) => makeJoint(`j-${d.id}-${end}`, d.id, pieceOf(face), 'dado', [], { depth: into, glue: false }))),
    hung: [],
    tracks: doors.map((d) => ({ door: d.id, left: o.left, right: o.right })),
  }
}

/** What a chest has besides its fixed front: a lid hinged on the strip left of the shelf over it, resting on the front's top edge, and a floor at mid-height when the plan raises it. */
function chestLid(l: Layout, cell: PlanCell, o: Opening, front: Extent): Pick<Filling, 'pieces' | 'joints'> {
  const floor = cell.shelves
    ? [l.panel({ id: `${o.id}-floor`, name: `Piso${o.label}`, role: 'shelf', normal: 'y', x: extent(ref(o.left), ref(o.right)), y: startAt(partway(o.bottom, o.top, 0.5, -l.half)), z: extent(ref(l.backFace), l.build.doors === 'overlay' ? o.front : shift(o.front, -l.t)), load: 'light', support: 'fixed' })]
    : []
  // At the top of the furniture the lid is the carcass's, one over every column.
  const strip = pieceOf(o.top)
  if (strip === 'top') return { pieces: floor, joints: [] }
  const id = `${o.id}-lid`
  const lid = makePiece({ id, name: `Tapa abatible${o.label}`, role: 'door', material: l.plan.material, normal: 'y', x: extent(ref(o.left, GAP), ref(o.right, -GAP)), y: startAt(ref(o.top)), z: extent(ref(`${strip}.z1`), front.to), edges: ['front', 'left', 'right'] })
  return { pieces: [lid, ...floor], joints: [lidHinge(l, id, strip)] }
}

/** What closes a cell: a fixed cover, or one or two door leaves with their hinges or their grooves. */
function frontsOf(l: Layout, cell: PlanCell, o: Opening): Fronts {
  const { plan, build } = l
  const overlaid = build.doors === 'overlay'
  // Overlay leaves close the front of the piece; inset ones sit flush with the carcass, wherever overlay drawer fronts put it.
  const leaf = { material: plan.material, normal: 'z' as const, z: endAt(overlaid ? ref('furniture.z1') : l.front), edges: ['front', 'back', 'left', 'right', 'top', 'bottom'] as Piece['edges'] }
  if (cell.content === 'closed' || cell.content === 'chest') {
    // Inset, a fixed cover fills the opening edge to edge and is screwed like any panel. A chest's stops under its lid, which rests on it.
    const box = overlaid ? { x: o.overlay.x, y: cell.content === 'chest' ? extent(o.overlay.y.from, ref(o.top)) : o.overlay.y } : { x: extent(ref(o.left), ref(o.right)), y: extent(ref(o.bottom), ref(o.top)) }
    const cover = makePiece({ ...leaf, id: `${o.id}-cover`, name: `${cell.content === 'chest' ? 'Frente' : 'Tapa'}${o.label}`, role: 'other', ...box })
    if (cell.content !== 'chest') return { pieces: [cover], joints: [], hung: [] }
    const lid = chestLid(l, cell, o, leaf.z)
    return { pieces: [cover, ...lid.pieces], joints: lid.joints, hung: [] }
  }
  if (cell.content !== 'door') return { pieces: [], joints: [], hung: [] }
  const closes = doorsIn(build, cell)
  if (closes === 'sliding') return slidingDoors(l, o, leavesOf(cell), o.front)

  const box = overlaid ? o.overlay : o.inset
  const [x0, x1] = [box.x.from!, box.x.to!]
  const doors =
    leavesOf(cell) === 1
      ? [{ id: `${o.id}-door`, name: `Puerta${o.label}`, x: extent(x0, x1), hinge: o.hangsLeft ? o.left : o.right }]
      : [
          { id: `${o.id}-door-left`, name: `Puerta izquierda${o.label}`, x: extent(x0, partway(o.left, o.right, 0.5, -GAP / 2)), hinge: o.left },
          { id: `${o.id}-door-right`, name: `Puerta derecha${o.label}`, x: extent(partway(o.left, o.right, 0.5, GAP / 2), x1), hinge: o.right },
        ]
  // An inset door is declared with its hinge, since it touches nothing; an overlay one gets it from completeJoints, straight or cranked by what it covers.
  const insetHinge = hingeFor(l.catalog, 'inset') ?? pickHardware(l.catalog, 'hinge')
  return {
    pieces: doors.map((d) => makePiece({ ...leaf, id: d.id, name: d.name, role: 'door', x: d.x, y: box.y })),
    joints: overlaid ? [] : doors.map((d) => makeJoint(`j-${d.id}`, d.id, pieceOf(d.hinge), 'cup-hinge', insetHinge ? [{ hardwareId: insetHinge.id, count: null }] : [])),
    hung: overlaid ? doors.map((d) => ({ door: d.id, upright: pieceOf(d.hinge) })) : [],
  }
}

/** A column to fill: where it stands and what it stacks. One of the grid runs between the bottom and the top; one inside a split cell, between that cell's boards. */
interface ColumnSpec extends Bounds {
  cells: PlanCell[]
  /** Column, cell, column… from the plan's columns down to this one. */
  path: number[]
  id: string
  /** For names: «1», or «1.2.1» inside a split cell. */
  name: string
  overX: Extent
  overBottom: Position
  overTop: Position
  /** The share of the width between the sides it takes, for which half its doors hang from. */
  span: [number, number]
  /** Only a column of the grid may stop short of the floor or the top. */
  range: ReturnType<typeof builtRange> | null
  /** Where its boards stop at the front: the carcass's own, or further in when sliding doors run in front of it. */
  front: Position
}

/** A column of the grid, as `fill` takes it. */
export function gridColumn(l: Layout, i: number): ColumnSpec {
  const { plan, n, seam } = l
  return {
    cells: plan.columns[i].cells, path: [i], id: `c${i + 1}`, name: `${i + 1}`,
    left: i === 0 ? 'side-left.x1' : `div-${i}.x1`, right: i === n - 1 ? 'side-right.x0' : `div-${i + 1}.x0`,
    bottom: 'bottom.y1', top: 'top.y0',
    // Overlay edges: over the outer sides almost to the edge, over a divider up to its middle.
    overX: extent(i === 0 ? ref('furniture.x0', GAP) : ref(`div-${i}.x0`, seam.after), i === n - 1 ? ref('furniture.x1', -GAP) : ref(`div-${i + 1}.x0`, seam.before)),
    overBottom: ref('bottom.y0', GAP), overTop: l.over ? ref('top.y0', -GAP) : ref('furniture.y1', -GAP),
    span: [i === 0 ? 0 : l.columnEdges[i - 1], l.columnEdges[i]], range: l.ranges[i], front: l.front,
  }
}

function mergeFilling(target: Filling, inner: Filling): void {
  target.pieces.push(...inner.pieces)
  target.joints.push(...inner.joints)
  target.hung.push(...inner.hung)
  target.rods.push(...inner.rods)
  target.cables.push(...inner.cables)
  target.drawers.push(...inner.drawers)
  target.choices.push(...inner.choices)
  target.tracks.push(...inner.tracks)
}

/** One column: its fixed shelves between cells, and what each cell holds; a split cell gets its dividers and fills its own columns the same way. */
export function fill(l: Layout, spec: ColumnSpec): Filling {
  const { half, seam, build } = l
  const { cells, id, range } = spec
  const m = cells.length
  const nested = spec.path.length > 1
  const middle = (spec.span[0] + spec.span[1]) / 2
  const hangsLeft = (hinges: CabinetConstruction['hinges']) => (hinges === 'left' || hinges === 'right' ? hinges === 'left' : Math.abs(middle - 0.5) < 1e-6 || (middle < 0.5) === (hinges === 'outside'))

  const separators = shares(cells.map((c) => c.height)).slice(0, -1).map((share, j) => {
    // Next to a void the fixed shelf is the column's own floor or roof.
    const edge =
      range && j + 1 === range.lo
        ? { name: `Piso de la columna ${spec.name}`, role: 'bottom' as const, load: 'medium' as const }
        : range && j === range.hi
          ? { name: `Techo de la columna ${spec.name}`, role: 'top' as const }
          : { name: `Repisa fija ${l.n > 1 || nested ? `${spec.name}.` : ''}${j + 1}`, role: 'shelf' as const }
    // Over a chest only a strip at the back stays fixed: the rest of the shelf is the lid, hinged on it.
    const chest = cells[j].content === 'chest' && !cells[j].columns
    const board = chest ? { name: `Tira fija de la tapa ${l.n > 1 || nested ? `${spec.name}.` : ''}${j + 1}`, role: 'shelf' as const, edges: [] } : edge
    return l.panel({ id: `${id}-sep-${j + 1}`, normal: 'y', x: extent(ref(spec.left), ref(spec.right)), y: startAt(partway(spec.bottom, spec.top, share, -half)), z: chest ? extent(ref(l.backFace), null, ASSUMPTIONS.lids.strip) : extent(ref(l.backFace), spec.front), ...board })
  })

  const filling: Filling = { pieces: separators, joints: [], hung: [], rods: [], cables: [], drawers: [], choices: [], tracks: [] }
  cells.forEach((cell, j) => {
    if (cell.content === 'void') return
    const bottom: FaceRef = j === 0 ? spec.bottom : `${id}-sep-${j}.y1`
    const top: FaceRef = j === m - 1 ? spec.top : `${id}-sep-${j + 1}.y0`
    const overBottom = j === 0 ? spec.overBottom : ref(`${id}-sep-${j}.y0`, seam.after)
    const overTop = j === m - 1 ? spec.overTop : ref(`${id}-sep-${j + 1}.y0`, seam.before)
    // With the box on the ground the floor board's lower edge is the ground: a drawer front that covered it would drag.
    const dragging = cell.content === 'drawer' && l.plan.base === 'floor' && overBottom.type === 'ref' && overBottom.ref === 'bottom.y0'
    const cellId = `${id}-h${j + 1}`
    const opening: Opening = {
      id: cellId,
      label: nested ? ` de la columna ${spec.name}${m > 1 ? ` (hueco ${j + 1})` : ''}` : `${l.n > 1 ? ` de la columna ${spec.name}` : ''}${m > 1 ? ` (hueco ${j + 1})` : ''}`,
      left: spec.left, right: spec.right, bottom, top,
      overlay: { x: spec.overX, y: extent(dragging ? ref('bottom.y0', ASSUMPTIONS.drawers.floorClearance) : overBottom, overTop) },
      inset: { x: extent(ref(spec.left, GAP), ref(spec.right, -GAP)), y: extent(ref(bottom, GAP), ref(top, -GAP)) },
      hangsLeft: hangsLeft(choiceIn(build, cell.own, 'hinges')), front: spec.front,
    }
    const choices = cell.own ?? {}

    if (cell.columns) {
      // A split cell: dividers between its boards, and each of its columns filled as any other. Behind sliding doors they all stop short of the tracks.
      const behind = slidBehind(l, cell)
      const front = behind ? shift(spec.front, -doorRoom(l, cell) - ASSUMPTIONS.sliding.between) : spec.front
      if (behind) {
        const doors = slidingDoors(l, opening, leavesOf(cell), spec.front)
        filling.pieces.push(...doors.pieces)
        filling.joints.push(...doors.joints)
        filling.tracks.push(...(doors.tracks ?? []))
        filling.choices.push(...doors.pieces.map((p): [string, CellChoices] => [p.id, choices]))
      }
      const edges = shares(cell.columns.map((c) => c.width))
      const k = cell.columns.length
      const [s0, s1] = spec.span
      filling.pieces.push(
        ...edges.slice(0, -1).map((share, d) =>
          l.panel({ id: `${cellId}-div-${d + 1}`, name: `Divisor ${d + 1} del hueco ${spec.name}.${j + 1}`, role: 'divider', normal: 'x', x: startAt(partway(spec.left, spec.right, share, -half)), y: extent(ref(bottom), ref(top)), z: extent(ref(l.backFace), front) }),
        ),
      )
      cell.columns.forEach((column, c) => {
        const inner = fill(l, {
          cells: column.cells, path: [...spec.path, j, c], id: `${cellId}-c${c + 1}`, name: `${spec.name}.${j + 1}.${c + 1}`,
          left: c === 0 ? spec.left : `${cellId}-div-${c}.x1`, right: c === k - 1 ? spec.right : `${cellId}-div-${c + 1}.x0`,
          bottom, top, overBottom, overTop, range: null, front,
          overX: extent(c === 0 ? spec.overX.from! : ref(`${cellId}-div-${c}.x0`, seam.after), c === k - 1 ? spec.overX.to! : ref(`${cellId}-div-${c + 1}.x0`, seam.before)),
          span: [s0 + (c === 0 ? 0 : edges[c - 1]) * (s1 - s0), s0 + edges[c] * (s1 - s0)],
        })
        mergeFilling(filling, inner)
      })
      return
    }

    const fronts = frontsOf(l, cell, opening)
    filling.pieces.push(...shelvesOf(l, cell, opening), ...fronts.pieces)
    filling.joints.push(...fronts.joints)
    filling.hung.push(...fronts.hung)
    filling.tracks.push(...(fronts.tracks ?? []))
    if (hangs(cell)) filling.rods.push({ id: `${cellId}-rod`, under: pieceOf(top), from: pieceOf(spec.left) })
    if (passesCables(cell)) filling.cables.push({ left: spec.left, right: spec.right, bottom })
    filling.choices.push(...fronts.pieces.filter((p) => p.role === 'door').map((p): [string, CellChoices] => [p.id, choices]))
    if (cell.content === 'drawer') filling.drawers.push({ cell: [...spec.path, j], choices, bounds: { left: spec.left, right: spec.right, bottom, top }, overlay: opening.overlay })
  })
  if (l.cellBacks) filling.pieces.push(...cellBacksOf(l, spec))
  return filling
}

/** With backs by cell, one board for each run of cells of a column that have one: over the outer boards whole, up to the middle of a divider or a shelf it shares. */
function cellBacksOf(l: Layout, spec: ColumnSpec): Piece[] {
  const { t, meet } = l
  const { cells, id, range } = spec
  const m = cells.length
  const backed = cells.map((cell) => !cell.columns && cell.content !== 'void' && l.hasBack(cell))
  const x = extent(spec.left === 'side-left.x1' ? ref('furniture.x0') : ref(spec.left, meet - t), spec.right === 'side-right.x0' ? ref('furniture.x1') : ref(spec.right, meet))
  // A column's own floor or roof, next to a void, is covered whole like the outer bottom and top.
  const from = (j: number): Position => (j === 0 ? (spec.bottom === 'bottom.y1' ? l.boxFloor : ref(spec.bottom, meet - t)) : range && j === range.lo ? ref(`${id}-sep-${j}.y0`) : ref(`${id}-sep-${j}.y1`, meet - t))
  const to = (j: number): Position => (j === m - 1 ? (spec.top === 'top.y0' ? ref('furniture.y1') : ref(spec.top, meet)) : range && j === range.hi ? ref(`${id}-sep-${j + 1}.y1`) : ref(`${id}-sep-${j + 1}.y0`, meet))
  return runs(backed).map(([a, b], k) =>
    makePiece({
      id: `${id}-back-${k + 1}`,
      name: `Trasera${l.n > 1 || spec.path.length > 1 ? ` de la columna ${spec.name}` : ''}${m > 1 ? (a === b ? ` (hueco ${a + 1})` : ` (huecos ${a + 1} a ${b + 1})`) : ''}`,
      role: 'back', material: backBoard(l.catalog).id, normal: 'z',
      x, y: extent(from(a), to(b)), z: startAt(ref('furniture.z0')),
    }),
  )
}

/** The stretches under the top of a column, wall to wall: one, or one per column of its top cell when that cell is split, since its dividers reach the top. */
export function topBays(column: PlanColumn, id: string, x: Extent): Extent[] {
  const j = column.cells.length - 1
  const inner = column.cells[j].columns
  if (!inner) return [x]
  const cellId = `${id}-h${j + 1}`
  return inner.flatMap((nested, c) => topBays(nested, `${cellId}-c${c + 1}`, extent(c === 0 ? x.from : ref(`${cellId}-div-${c}.x1`), c === inner.length - 1 ? x.to : ref(`${cellId}-div-${c + 1}.x0`))))
}
