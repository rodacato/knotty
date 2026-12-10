import { endAt, extent, ref, startAt } from '../../../design/builders'
import type { Design, Pulls } from '../../../design/schema'
import { analyze } from '../../../checks/analysis'
import { completeJoints, hingeOn } from '../../../design/joints'
import { lifts, slides } from '../../../design/doors'
import { resolveGeometry } from '../../../design/resolve'
import { withFrontCuts, withTrackGrooves, type Track } from '../../../design/frontCuts'
import { lidNote, notchNote, pullFor, rodNote, slidingNote, type FrontMount } from '../fronts'
import { cableNote, withCablePasses, type CablePass } from '../cablePass'
import { backBoard, type Catalog } from '../../../materials/catalog'
import { applyOperations } from '../../../editing/operations/apply'
import type { Operation } from '../../../editing/operations/schema'
import { legStyleNote, styledLegs } from '../legs'
import { knockDown, needsKnockDown } from '../assembly'
import { withEdges } from '../edgeBanding'
import { addDrawers, TALL_DOOR, wholeMillimetres, type AddDrawer } from '../common'
import { DEFAULT_FINGERS, fingerDrawers, fingerDrawersNote, withFingerBoxes, withFingerCuts } from '../fingerJoints'
import { choiceIn, toppedByLid, type CabinetPlan, type CellChoice, type CellChoices, type PlanCell, type PlanColumn } from './schema'
import { CHESTS_MISPLACED, chestsFit, lidRoom, NESTING_MISPLACED, nestingFits, VOIDS_MISPLACED, voidsFit } from './rules'
import { firstBackNamed, HANGING_RAIL, layoutOf, TALL_DOOR_NOTE, type Layout } from './layout'
import { carcass, dividers, legBase, topJoints } from './carcass'
import { fill, gridColumn, topBays, type Filling } from './columns'

export interface BuiltCabinet {
  design: Design
  /** Cells that could not be built as asked, for the person. */
  notes: string[]
}

/** What a carpenter adds without being asked, each kept only if the design still holds: a support under each divider on a kick, a rail for the wall screws when hung. */
function withExtras(l: Layout, design: Design): Design {
  const { plan, panel, catalog, onFloor, backFace } = l
  const extras: Operation[] = []
  if (plan.base === 'kick')
    l.columnEdges.slice(0, -1).forEach(
      (_, i) => onFloor[i] && onFloor[i + 1] && extras.push({ op: 'addPiece', piece: panel({ id: `bottom-support-${i + 1}`, name: `Apoyo del piso ${i + 1}`, role: 'divider', normal: 'x', x: startAt(ref(`div-${i + 1}.x0`)), y: extent(ref('furniture.y0'), ref('bottom.y0')), z: extent(ref(backFace), ref('kick.z0')) }) }),
    )
  if (plan.wallMounted && plan.base === 'floor' && !l.voids) {
    const bays = plan.columns.flatMap((column, i) => topBays(column, `c${i + 1}`, l.between(i, i)))
    bays.forEach((x, k) => {
      const [id, name] = bays.length === 1 ? ['hanging-rail', 'Listón de colgar'] : [`hanging-rail-${k + 1}`, `Listón de colgar ${k + 1}`]
      extras.push({ op: 'addPiece', piece: panel({ id, name, role: 'brace', normal: 'z', x, y: extent(null, ref('top.y0'), HANGING_RAIL), z: startAt(ref(backFace)) }) })
    })
  }
  return extras.reduce((kept, extra) => {
    const result = applyOperations(kept, [extra], catalog)
    return result.ok && analyze(completeJoints(result.value.design, catalog), catalog).valid ? result.value.design : kept
  }, design)
}

/** The last of the build, which needs the pieces in place: the hinges of overlay doors, and what is cut into drawer boxes and fronts. */
function finished(l: Layout, built: Design, hung: Filling['hung'], choices: Map<string, CellChoices>, cables: CablePass[], tracks: Track[]): BuiltCabinet {
  const { plan, catalog } = l
  const chosen = <K extends CellChoice>(id: string, key: K) => choiceIn(plan.construction, choices.get(id), key)
  const drawerFronts = new Set(built.pieces.filter((p) => p.role === 'drawer-front').map((p) => p.id))
  const mountOf = (id: string): FrontMount => (drawerFronts.has(id) ? plan.construction.drawerFronts : lifts(built, id) ? 'lid' : chosen(id, 'doors'))
  const pullsOf = (id: string) => pullFor(chosen(id, 'pulls'), mountOf(id))
  const fingers = plan.drawerFingers ?? DEFAULT_FINGERS
  const notes: string[] = []
  let design = built
  const geometry = resolveGeometry(design, catalog)
  if (geometry.ok) {
    const byId = new Map(design.pieces.map((p) => [p.id, p]))
    const declared = hung.flatMap((h) => {
      const door = byId.get(h.door)
      const upright = byId.get(h.upright)
      return door && upright ? [{ ...hingeOn(door, upright, geometry.value.boxes, catalog), id: `j-${h.door}` }] : []
    })
    design = { ...design, joints: [...design.joints, ...declared] }
  }
  const fronts = design.pieces.filter((p) => p.role === 'door' || p.role === 'drawer-front').map((p) => p.id)
  const cutBoxes = geometry.ok && design.joints.some((u) => u.type === 'finger') ? withFingerCuts(design, geometry.value.boxes, fingers) : design
  const grooved = geometry.ok ? withTrackGrooves(cutBoxes, geometry.value.boxes, tracks) : cutBoxes
  const cutFronts = geometry.ok ? withFrontCuts(grooved, geometry.value.boxes, (p) => ({ notch: pullsOf(p.id) === 'notch', grooved: chosen(p.id, 'fronts') === 'grooved' })) : cutBoxes
  const passed = geometry.ok && cables.length ? withCablePasses(cutFronts, geometry.value, cables) : { design: cutFronts, holes: 0 }
  const withPulls: Design = { ...passed.design, ...pullsField(plan.construction.pulls ?? 'none', fronts, pullsOf) }
  const notched = fronts.filter((id) => pullsOf(id) === 'notch').length
  if (notched) notes.push(notchNote(notched))
  const sliding = design.pieces.filter((p) => p.role === 'door' && slides(design, p.id)).length
  if (sliding) notes.push(slidingNote(sliding, l.t))
  const tallDoors = geometry.ok && design.pieces.some((p) => p.role === 'door' && !slides(design, p.id) && !lifts(design, p.id) && (geometry.value.boxes.get(p.id)?.y1 ?? 0) - (geometry.value.boxes.get(p.id)?.y0 ?? 0) > TALL_DOOR)
  if (tallDoors) notes.push(TALL_DOOR_NOTE)
  const lids = design.pieces.filter((p) => lifts(design, p.id)).length
  if (lids) notes.push(lidNote(lids))
  const hanging = design.rods?.length
  if (hanging) notes.push(rodNote(hanging))
  if (cables.length) notes.push(cableNote(cables.length, passed.holes))
  const fingeredTops = design.joints.filter((u) => u.type === 'finger' && u.b.startsWith('top')).length
  if (fingeredTops) notes.push(`Cubierta con dedos en ${fingeredTops} ${fingeredTops === 1 ? 'esquina' : 'esquinas'}, ${fingers} por esquina: los costados suben hasta la cara de arriba. Se cortan con router en mesa o con sierra de mesa y plantilla, y se arman con pegamento. Quedan a la vista.`)
  const withFingers = fingerDrawers(design)
  if (withFingers) notes.push(fingerDrawersNote(withFingers, fingers))
  // Keep shelf grain across its supporting sides even when clearance makes depth the longer face dimension.
  const withShelfGrain: Design = geometry.ok ? { ...withPulls, pieces: withPulls.pieces.map((p) => {
    const box = geometry.value.boxes.get(p.id)
    return p.role === 'shelf' && p.normal === 'y' && box ? { ...p, grain: box.x1 - box.x0 >= box.z1 - box.z0 ? 'length' : 'width' } : p
  }) } : withPulls
  return { design: completeJoints(withShelfGrain, catalog), notes }
}

/** The furniture's pulls, and the fronts whose cell says otherwise; none at all says nothing. */
function pullsField(pulls: Pulls, fronts: string[], pullsOf: (id: string) => Pulls): Pick<Design, 'pulls' | 'pullsOf'> {
  const own = fronts.filter((id) => pullsOf(id) !== pulls)
  return { ...(pulls === 'none' ? {} : { pulls }), ...(own.length ? { pullsOf: Object.fromEntries(own.map((id) => [id, pullsOf(id)])) } : {}) }
}

/** Columns with some cells built as open ones, split cells looked into: what a void with nothing to hang from, or a drawer that does not fit, becomes. */
const openCells = (columns: PlanColumn[], which: (cell: PlanCell, path: number[]) => boolean, path: number[] = []): PlanColumn[] =>
  columns.map((col, i) => ({
    ...col,
    cells: col.cells.map((cell, j) =>
      cell.columns ? { ...cell, columns: openCells(cell.columns, which, [...path, i, j]) } : which(cell, [...path, i, j]) ? { ...cell, content: 'open' as const, shelves: 0, doors: null } : cell,
    ),
  }))
const opened = (plan: CabinetPlan, which: (cell: PlanCell, path: number[]) => boolean): CabinetPlan => ({ ...plan, columns: openCells(plan.columns, which) })

/** A chest with nowhere for its lid to go is built covered, and said. */
const withoutLooseChests = (columns: PlanColumn[], lidded: boolean): PlanColumn[] =>
  columns.map((col) => ({
    ...col,
    cells: col.cells.map((cell, j) =>
      cell.columns ? { ...cell, columns: withoutLooseChests(cell.columns, false) } : cell.content === 'chest' && !lidRoom(col, j) && !(lidded && j === col.cells.length - 1) ? { ...cell, content: 'closed' as const, shelves: null } : cell,
    ),
  }))

export function buildCabinet(plan: CabinetPlan, catalog: Catalog): BuiltCabinet {
  // A void inside a split cell has nothing to hang from either: it is built as an open cell, and said.
  if (!nestingFits(plan)) {
    const built = buildCabinet(opened(plan, (cell, path) => path.length > 2 && cell.content === 'void'), catalog)
    return { design: built.design, notes: [NESTING_MISPLACED, ...built.notes] }
  }
  if (!voidsFit(plan)) {
    const built = buildCabinet(opened(plan, (cell) => cell.content === 'void'), catalog)
    return { design: built.design, notes: [VOIDS_MISPLACED, ...built.notes] }
  }
  if (!chestsFit(plan)) {
    const built = buildCabinet({ ...plan, columns: withoutLooseChests(plan.columns, toppedByLid(plan)) }, catalog)
    return { design: built.design, notes: [CHESTS_MISPLACED, ...built.notes] }
  }
  const l = layoutOf(plan, catalog)
  const { build, t } = l
  // A column at an end that stops short of the floor takes the legs of that end up to its own floor.
  const last = plan.columns.length - 1
  const ends = { left: l.onFloor[0] ? 'bottom.y0' : `${l.floorBoard(0)}.y0`, right: l.onFloor[last] ? 'bottom.y0' : `${l.floorBoard(last)}.y0` } as const
  const stand = l.onLegs ? legBase(plan, t, l.overlays ? t : 0, l.columnEdges.slice(0, -1).map((share) => t + share * (plan.dimensions.width - 2 * t)), ends) : { pieces: [], joints: [] }
  const columns = plan.columns.map((_, i) => fill(l, gridColumn(l, i)))
  const asked = columns.flatMap((c) => c.drawers)
  const rods = columns.flatMap((c) => c.rods)
  const drawers = asked.map(({ bounds }, k): AddDrawer => ({ op: 'addDrawer', group: `drawer-${k + 1}`, name: `Cajón ${k + 1}`, ...bounds, front: build.drawerFronts === 'overlay' ? 'furniture.z1' : 'side-left.z1', back: l.backFace, material: plan.material, bottomMaterial: backBoard(catalog).id }))

  // A cabinet's plan does not say whether it is a bookcase or a wardrobe: its design has no `kind` and the checks by use read its name.
  const shared: Design = {
    schema: 1,
    name: plan.name,
    dimensions: { width: plan.dimensions.width, height: plan.dimensions.height, depth: plan.dimensions.depth },
    wallAnchored: plan.wallMounted,
    notes: '',
    pieces: firstBackNamed([...carcass(l), ...stand.pieces, ...dividers(l), ...columns.flatMap((c) => c.pieces)]),
    joints: [...stand.joints, ...topJoints(l), ...columns.flatMap((c) => c.joints)],
    ...(rods.length ? { rods } : {}),
  }
  const design = wholeMillimetres(shared, catalog)
  const overlayOf = new Map(drawers.map((d, k) => [d.group, asked[k].overlay]))
  // An overlay front is the inset one grown over the edges and brought forward; the box follows it.
  const withFronts = (built: Design, drawer: AddDrawer): Design => {
    const overlay = overlayOf.get(drawer.group)
    if (build.drawerFronts !== 'overlay' || !overlay) return built
    const frontId = `${drawer.group}-front`
    return { ...built, pieces: built.pieces.map((p) => (p.id === frontId ? { ...p, x: overlay.x, y: overlay.y, z: endAt(ref('furniture.z1')) } : p)) }
  }
  const placed = addDrawers(design, drawers, catalog, withFronts)
  // A drawer that does not fit is left as an open cell; the carcass was set back for its front, so it is built again without it.
  const dropped = drawers.flatMap((d, k) => (placed.design.pieces.some((p) => p.id === `${d.group}-front`) ? [] : [asked[k].cell]))
  if (dropped.length) {
    const rebuilt = buildCabinet(opened(plan, (_, path) => dropped.some((cell) => cell.join('.') === path.join('.'))), catalog)
    return { design: rebuilt.design, notes: [...placed.notes, ...rebuilt.notes] }
  }

  const boxed = build.drawerCorners === 'fingers' ? withFingerBoxes(placed.design, catalog) : placed.design
  const choices = new Map([...columns.flatMap((c) => c.choices), ...drawers.map((d, k): [string, CellChoices] => [`${d.group}-front`, asked[k].choices])])
  const done = finished(l, withExtras(l, boxed), columns.flatMap((c) => c.hung), choices, columns.flatMap((c) => c.cables), columns.flatMap((c) => c.tracks))
  return { design: withEdges(knockDown(done.design, plan.assembly, catalog, needsKnockDown(plan.dimensions) ? undefined : () => 'body'), plan.edges), notes: [...placed.notes, ...done.notes, ...legStyleNote(styledLegs(done.design.pieces))] }
}
