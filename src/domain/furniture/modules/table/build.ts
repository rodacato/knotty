import { ASSUMPTIONS, pocketScrewId } from '../../../assumptions'
import { maxSpan } from '../../../checks/structure/rules/deflection'
import { endAt, extent, makeJoint, partway, ref, startAt } from '../../../design/builders'
import { withFrontCuts } from '../../../design/frontCuts'
import { completeJoints } from '../../../design/joints'
import { resolveGeometry } from '../../../design/resolve'
import type { Design, Extent, FaceRef, Hole, Joint, Piece, Pulls, Round } from '../../../design/schema'
import { backBoard, materialById, type Catalog } from '../../../materials/catalog'
import { stiffness } from '../../../materials/grades'
import { knockDown } from '../assembly'
import { addDrawers, CABLE_HOLE, CABLE_RISE, KICK_HEIGHT, KICK_SETBACK, LEG_LEAN, LEG_WIDTH, legLayers, MAX_SPAN, panelOf, supportsAcross, thicknessOf, wholeMillimetres, type AddDrawer } from '../common'
import { withEdges } from '../edgeBanding'
import { notchNote } from '../fronts'
import { legStyleNote, splayed, styled, styledLegs } from '../legs'
import { APRON, LOAD, MAX_END_INSET, MODESTY, passesCables, PEDESTAL, pedestalPulls, SHELF_HEIGHT, STRETCHER_RISE, stretcherOf, TABLE_KIND, TOP_ROUND, type TablePlan } from './schema'

const ENDS = ['left', 'right'] as const
type End = (typeof ENDS)[number]
type Row = 'front' | 'back'

/** What the plan settles once and every part of the table reads. */
function layoutOf(plan: TablePlan, catalog: Catalog) {
  const desk = plan.use === 'desk'
  const inset = Math.min(plan.overhang, MAX_END_INSET)
  const backInset = desk ? 0 : inset
  const pedestal = desk && plan.pedestal.side !== 'none' && plan.pedestal.drawers > 0 ? plan.pedestal.side : null
  return {
    plan,
    catalog,
    t: thicknessOf(catalog, plan.material),
    panel: panelOf(plan.material),
    desk,
    inset,
    backInset,
    pedestal,
    // Four legs instead of two panel ends; the side that carries the pedestal keeps its panel.
    legs: { left: plan.legs === 'legs' && pedestal !== 'left', right: plan.legs === 'legs' && pedestal !== 'right' },
    endY: extent(ref('furniture.y0'), ref('top.y0')),
    endsZ: extent(ref('furniture.z0', backInset), ref('furniture.z1', -inset)),
  }
}
type Layout = ReturnType<typeof layoutOf>

/** One side of the open part under the top: the face that bounds it, and the piece an apron meets there in each row. */
type Bound = { face: FaceRef } & Record<Row, string>
/** The open part, between its left and right bounds. */
type Open = [Bound, Bound]
const endThickness = (l: Layout, end: End) => (l.legs[end] ? 2 * l.t : l.t)

/** The inner face of an end: its panel, or the inner layer of its legs. */
function endBound(l: Layout, end: End): Bound {
  const face = end === 'left' ? 'x1' : 'x0'
  if (!l.legs[end]) return { face: `side-${end}.${face}`, front: `side-${end}`, back: `side-${end}` }
  return { face: `leg-front-${end}-2.${face}`, front: `leg-front-${end}-2`, back: `leg-back-${end}-2` }
}

/** The side of a leg that faces the other row: the one a tapered leg is cut on. */
const INNER = { front: 'start', back: 'end' } as const
/** How far the supports of a row stand in from its edge of the top. */
const rowInset = (l: Layout, row: Row) => (row === 'front' ? l.inset : l.backInset)
/** A corner leg leans out to its edge of the top only while its foot stays under it; without that room it narrows instead. */
const leans = (l: Layout, row: Row) => l.plan.legStyle === 'splayed' && rowInset(l, row) >= LEG_LEAN
/** A leg that does not lean is cut as the plan says, and one asked to lean, narrowed. */
const upright = (plan: TablePlan) => (plan.legStyle === 'splayed' ? 'tapered' : plan.legStyle)

function ends(l: Layout): Piece[] {
  const { plan, inset, backInset, endY } = l
  const lean = { front: leans(l, 'front') ? LEG_LEAN : 0, back: leans(l, 'back') ? LEG_LEAN : 0 }
  const legZ = { front: extent(null, ref('furniture.z1', lean.front - inset), LEG_WIDTH + lean.front), back: extent(ref('furniture.z0', backInset - lean.back), null, LEG_WIDTH + lean.back) }
  return ENDS.flatMap((end) => {
    const [side, name, towards] = end === 'left' ? ['izquierdo', 'izquierda', 'right' as const] : ['derecho', 'derecha', 'left' as const]
    const x = end === 'left' ? startAt(ref('furniture.x0', plan.overhang)) : endAt(ref('furniture.x1', -plan.overhang))
    if (!l.legs[end]) return [l.panel({ id: `side-${end}`, name: `Costado ${side}`, role: 'side', normal: 'x', x, y: endY, z: l.endsZ })]
    return (['front', 'back'] as const).flatMap((row) => {
      const layers = legLayers(plan.material, `leg-${row}-${end}`, `Pata ${row === 'front' ? 'delantera' : 'trasera'} ${name}`, x, towards, endY, legZ[row])
      return lean[row] ? splayed(layers, INNER[row]) : styled(layers, upright(plan), INNER[row])
    })
  })
}

/** The drawer pedestal of a desk: its box, its drawers, and its inner side as the bound of the open part. */
function pedestalBox(l: Layout, side: End): { pieces: Piece[]; drawers: AddDrawer[]; bound: Bound } {
  const { plan, catalog, panel, t, endY } = l
  const outer = `side-${side}`
  const [left, right]: [FaceRef, FaceRef] = side === 'left' ? ['side-left.x1', 'ped-div.x0'] : ['ped-div.x1', 'side-right.x0']
  const between = extent(ref(left), ref(right))
  const zBox = extent(ref('ped-back.z1'), ref(`${outer}.z1`))
  const n = plan.pedestal.drawers
  const pieces = [
    panel({ id: 'ped-div', name: 'Costado interior de la cajonera', role: 'divider', normal: 'x', x: side === 'left' ? startAt(ref('side-left.x1', PEDESTAL - 2 * t)) : endAt(ref('side-right.x0', -(PEDESTAL - 2 * t))), y: endY, z: l.endsZ }),
    panel({ id: 'ped-back', name: 'Trasera de la cajonera', role: 'back', normal: 'z', x: between, y: endY, z: startAt(ref(`${outer}.z0`)) }),
    panel({ id: 'ped-kick', name: 'Zoclo de la cajonera', role: 'kick', normal: 'z', x: between, y: extent(ref('furniture.y0'), null, KICK_HEIGHT.pedestal), z: endAt(ref(`${outer}.z1`, -KICK_SETBACK)) }),
    panel({ id: 'ped-bottom', name: 'Piso de la cajonera', role: 'bottom', normal: 'y', x: between, y: startAt(ref('ped-kick.y1')), z: zBox, load: 'medium' }),
    ...Array.from({ length: n - 1 }, (_, i) => i + 1).map((k) =>
      panel({ id: `ped-sep-${k}`, name: `Separador ${k} de la cajonera`, role: 'shelf', normal: 'y', x: between, y: startAt(partway('ped-bottom.y1', 'top.y0', k / n, -t / 2)), z: zBox, load: 'light' }),
    ),
  ]
  const drawers = Array.from({ length: n }, (_, i): AddDrawer => ({
    op: 'addDrawer',
    group: `drawer-${i + 1}`,
    name: `Cajón ${i + 1}`,
    left,
    right,
    bottom: i === 0 ? 'ped-bottom.y1' : `ped-sep-${i}.y1`,
    top: i === n - 1 ? 'top.y0' : `ped-sep-${i + 1}.y0`,
    front: `${outer}.z1`,
    back: 'ped-back.z1',
    material: plan.material,
    bottomMaterial: backBoard(catalog).id,
  }))
  return { pieces, drawers, bound: { face: side === 'left' ? 'ped-div.x1' : 'ped-div.x0', front: 'ped-div', back: 'ped-div' } }
}

/** How the drawers of the pedestal are opened, once they are in place: a notch routed in each front, or a handle the purchase counts from the design. */
function withPulls(design: Design, pulls: Pulls, catalog: Catalog): { design: Design; notes: string[] } {
  const fronts = design.pieces.filter((p) => p.role === 'drawer-front').length
  const geo = pulls === 'none' || !fronts ? null : resolveGeometry(design, catalog)
  if (!geo?.ok) return { design, notes: [] }
  const cut = pulls === 'notch' ? withFrontCuts(design, geo.value.boxes, () => ({ notch: true, grooved: false })) : design
  return { design: { ...cut, pulls }, notes: pulls === 'notch' ? [notchNote(fronts)] : [] }
}

/** Aprons front and back tie the ends; screwed from inside with pocket screws, they keep the table square. Legs take one more on each side. */
function aprons(l: Layout, open: Open): { pieces: Piece[]; joints: Joint[] } {
  const { panel, t, desk } = l
  const screws = [{ hardwareId: pocketScrewId(t), count: 2 }]
  const x = extent(ref(open[0].face), ref(open[1].face))
  const pieces = [
    panel({ id: 'apron-front', name: 'Faldón del frente', role: 'apron', normal: 'z', x, y: extent(null, ref('top.y0'), APRON), z: endAt(ref('furniture.z1', -l.inset)) }),
    panel({ id: 'apron-back', name: desk ? 'Faldón trasero' : 'Faldón de atrás', role: 'apron', normal: 'z', x, y: extent(null, ref('top.y0'), desk ? MODESTY : APRON), z: startAt(ref('furniture.z0', l.backInset)) }),
  ]
  const joints = (['front', 'back'] as const).flatMap((row) => open.map((bound) => makeJoint(`j-apron-${row}-${bound[row]}`, `apron-${row}`, bound[row], 'pocket-screw', screws)))
  for (const end of ENDS) {
    if (!l.legs[end]) continue
    const [front, back] = [`leg-front-${end}-1`, `leg-back-${end}-1`]
    pieces.push(panel({ id: `apron-${end}`, name: `Faldón ${end === 'left' ? 'izquierdo' : 'derecho'}`, role: 'apron', normal: 'x', x: end === 'left' ? startAt(ref(`${front}.x0`)) : endAt(ref(`${front}.x1`)), y: extent(null, ref('top.y0'), APRON), z: extent(ref(`${back}.z1`), ref(`${front}.z0`)) }))
    for (const leg of [front, back]) joints.push(makeJoint(`j-apron-${end}-${leg}`, `apron-${end}`, leg, 'pocket-screw', screws))
  }
  return { pieces, joints }
}

/** What holds the top across the open part: cleats between the aprons, so it never spans more than it can, and legs in between where two would stand too far apart. */
function supports(l: Layout, open: Open): { pieces: Piece[]; middleLegs: number } {
  const { plan, panel, t, pedestal, endY } = l
  const [left, right] = [open[0].face, open[1].face]
  const openWidth = plan.dimensions.width - 2 * plan.overhang - (pedestal ? PEDESTAL + endThickness(l, pedestal === 'left' ? 'right' : 'left') : endThickness(l, 'left') + endThickness(l, 'right'))
  // A heavy top (a workbench) cannot span the usual cleat spacing: R1's own limit sets how far it goes.
  const board = materialById(l.catalog, plan.material)
  const topSpan = board ? Math.min(MAX_SPAN, maxSpan(plan.dimensions.depth, t, LOAD[plan.use], stiffness(board.grade, board.thickness).parallel)) : MAX_SPAN
  const cleats = supportsAcross(openWidth, t, topSpan)
  const middle = plan.legs === 'legs' ? supportsAcross(openWidth, 2 * t, ASSUMPTIONS.legs.maxSpan) : 0
  const onMiddleLeg = (share: number) => Array.from({ length: middle }, (_, j) => (j + 1) / (middle + 1)).some((m) => Math.abs(m - share) < 1e-9)
  const room = plan.dimensions.depth - l.backInset - l.inset - 2 * t
  const twoRows = room > 2 * LEG_WIDTH
  const pieces: Piece[] = []
  for (let k = 1; k <= middle; k++) {
    const first = startAt(partway(left, right, k / (middle + 1), -t))
    const rows: [Row | '', string, Extent][] = twoRows
      ? [['front', 'del frente', extent(null, ref('apron-front.z0'), LEG_WIDTH)], ['back', 'de atrás', extent(ref('apron-back.z1'), null, LEG_WIDTH)]]
      : [['', '', extent(ref('apron-back.z1'), ref('apron-front.z0'))]]
    for (const [row, words, z] of rows) {
      const layers = legLayers(plan.material, `leg-middle-${k}${row ? `-${row}` : ''}`, `Pata intermedia ${middle > 1 ? `${k} ` : ''}${words}`.trim(), first, 'right', endY, z)
      // A leg that fills the depth between the aprons has no inner side: it stays straight.
      pieces.push(...(row ? styled(layers, upright(plan), INNER[row]) : layers))
    }
  }
  // A cleat that falls on a middle leg runs between its front and back posts, or is the leg itself.
  for (let k = 1; k <= cleats; k++) {
    const share = k / (cleats + 1)
    const middleIndex = Math.round(share * (middle + 1))
    const atLeg = onMiddleLeg(share)
    if (atLeg && !twoRows) continue
    const z = atLeg ? extent(ref(`leg-middle-${middleIndex}-back-1.z1`), ref(`leg-middle-${middleIndex}-front-1.z0`)) : extent(ref('apron-back.z1'), ref('apron-front.z0'))
    pieces.push(panel({ id: `rail-${k}`, name: `Travesaño ${k}`, role: 'divider', normal: 'x', x: startAt(partway(left, right, share, -t / 2)), y: extent(ref('apron-front.y0'), ref('top.y0')), z }))
  }
  return { pieces, middleLegs: middle }
}

/** The low shelf of a coffee or side table, a workbench or a bench, on short feet; a desk and a long table on legs take none, and say why. */
function lowShelf(l: Layout, open: Open, middleLegs: number): { pieces: Piece[]; notes: string[] } {
  const { plan, panel, t, desk } = l
  if (!plan.shelf) return { pieces: [], notes: [] }
  if (desk) return { pieces: [], notes: ['Un escritorio no lleva repisa baja: estorba las piernas.'] }
  if (middleLegs > 0) return { pieces: [], notes: ['Una mesa tan larga sobre patas no lleva repisa baja: las patas de en medio estorban.'] }
  const [left, right] = [open[0].face, open[1].face]
  // The shelf sits close to the floor: short feet under it are simpler than anything above.
  const feet = supportsAcross(plan.dimensions.width - 2 * plan.overhang - endThickness(l, 'left') - endThickness(l, 'right'), t)
  return {
    pieces: [
      panel({ id: 'low-shelf', name: 'Repisa baja', role: 'shelf', normal: 'y', x: extent(ref(left), ref(right)), y: startAt(ref('furniture.y0', SHELF_HEIGHT)), z: l.endsZ, load: 'light' }),
      ...Array.from({ length: feet }, (_, i) => i + 1).map((k) =>
        panel({ id: `shelf-leg-${k}`, name: `Apoyo ${k} de la repisa`, role: 'divider', normal: 'x', x: startAt(partway(left, right, k / (feet + 1), -t / 2)), y: extent(ref('furniture.y0'), ref('low-shelf.y0')), z: l.endsZ }),
      ),
    ],
    notes: [],
  }
}

/** Low stretchers: one per end on legs, screwed to the inner face of its two legs, so a leg cut on a slant meets it the same; and for an H, a long one between them. Under a leg that leans it stops where a straight leg would, inside the foot. */
function stretchers(l: Layout): { pieces: Piece[]; notes: string[] } {
  const run = stretcherOf(l.plan)
  const tied = run === 'none' ? [] : ENDS.filter((end) => l.legs[end])
  if (!tied.length) return { pieces: [], notes: [] }
  const y = extent(ref('furniture.y0', STRETCHER_RISE), null, APRON)
  const lean = { front: leans(l, 'front') ? LEG_LEAN : 0, back: leans(l, 'back') ? LEG_LEAN : 0 }
  const pieces = tied.map((end) =>
    l.panel({ id: `stretcher-${end}`, name: `Travesaño bajo ${end === 'left' ? 'izquierdo' : 'derecho'}`, role: 'apron', normal: 'x', x: end === 'left' ? startAt(ref('leg-front-left-2.x1')) : endAt(ref('leg-front-right-2.x0')), y, z: extent(ref(`leg-back-${end}-2.z0`, lean.back), ref(`leg-front-${end}-2.z1`, -lean.front)) }),
  )
  const long = run === 'h' && tied.length === 2
  if (long) pieces.push(l.panel({ id: 'stretcher-long', name: 'Larguero bajo', role: 'apron', normal: 'z', x: extent(ref('stretcher-left.x1'), ref('stretcher-right.x0')), y, z: startAt(partway('stretcher-left.z0', 'stretcher-left.z1', 0.5, -l.t / 2)) }))
  const ends = tied.length === 1 ? 'Travesaño bajo en el extremo con patas' : 'Travesaño bajo en cada extremo'
  return { pieces, notes: [`${ends}, a ${STRETCHER_RISE} mm del piso: va por dentro de las dos patas, pegado y atornillado a su cara.${long ? ' El larguero une los dos travesaños por el centro.' : ''}`] }
}

/** The blocks a table comes apart into: each end (its legs with their short apron and low stretcher, or its panel, and a desk's pedestal), the long aprons with their cross members and the long stretcher, the low shelf on its feet, each middle leg and the top. */
function blockOf(l: Layout): (piece: Piece) => string {
  return ({ id }) => {
    if (id === 'top') return 'top'
    if (id.startsWith('ped-')) return `end-${l.pedestal}`
    if (id === 'low-shelf' || id.startsWith('shelf-leg-')) return 'shelf'
    if (id.startsWith('leg-middle-')) return id.replace(/-\d+$/, '')
    const end = /-(left|right)(-|$)/.exec(id)
    return end ? `end-${end[1]}` : 'frame'
  }
}

/** What stands under a corner of the top has its own corner this far in from both edges; the round covers it while it stays inside the arc. */
const roundCovers = (inset: number) => inset >= TOP_ROUND * (1 - Math.SQRT1_2)

/** The corners of the top that can be rounded without showing what is under them: none where an end reaches the edge, as the back of a desk does. */
function topRounds(l: Layout): Round[] {
  if (l.plan.corners !== 'rounded') return []
  const rows = [['start', l.backInset], ['end', l.inset]] as const
  return rows.flatMap(([z, inset]) => (roundCovers(Math.min(l.plan.overhang, inset)) ? (['start', 'end'] as const).map((x): Round => ({ x, y: null, z, radius: TOP_ROUND })) : []))
}

/** Why legs asked to lean do not, where they stand at the edge of the top. */
function leanNote(l: Layout): string[] {
  if (l.plan.legStyle !== 'splayed' || !ENDS.some((end) => l.legs[end])) return []
  if (!leans(l, 'front')) return [`Las patas no se abren con la cubierta a menos de ${LEG_LEAN} mm de vuelo: el pie saldría de la cubierta. Solo se adelgazan; dale más vuelo para abrirlas.`]
  return leans(l, 'back') ? [] : ['Las patas de atrás no se abren: van a la orilla, contra el muro. Solo se adelgazan.']
}

const roundsNote = (plan: TablePlan, rounds: number): string[] =>
  plan.corners !== 'rounded'
    ? []
    : rounds === 0
      ? ['Con la cubierta al ras no se redondean las esquinas: asomaría lo que va debajo. Dale vuelo a la cubierta.']
      : [`Cubierta con ${rounds} esquinas redondeadas a ${TOP_ROUND} mm de radio: se marcan con un compás o una tapa, se cortan con caladora y se emparejan con lija.${rounds < 4 ? ' Atrás quedan rectas, donde los costados llegan a la orilla.' : ''}`]

/** The hole of a cable pass in the top: a diameter in front of the back apron, as near the middle of the length as it finds nothing under it. The low shelf and the low stretchers do not count, a leg, a cleat or a drawer does; none when the whole length is taken. */
function topHole(design: Design, catalog: Catalog): Hole | null {
  const geo = resolveGeometry(design, catalog)
  const [top, apron] = geo.ok ? [geo.value.boxes.get('top'), geo.value.boxes.get('apron-back')] : []
  if (!geo.ok || !top || !apron) return null
  const r = CABLE_HOLE / 2
  const z = apron.z1 + CABLE_RISE
  const under = design.pieces.filter((p) => p.id !== 'top' && p.id !== 'low-shelf' && !p.id.startsWith('shelf-leg-') && !p.id.startsWith('stretcher-')).flatMap((p) => geo.value.boxes.get(p.id) ?? [])
  const clear = (x: number) => under.every((b) => b.x1 <= x - r || b.x0 >= x + r || b.z1 <= z - r || b.z0 >= z + r)
  const middle = (top.x0 + top.x1) / 2
  const reach = (top.x1 - top.x0) / 2 - TOP_ROUND - r
  for (let off = 0; off <= reach; off += 10) for (const x of off ? [middle - off, middle + off] : [middle]) if (clear(x)) return { x: x - top.x0, y: null, z: z - top.z0, diameter: CABLE_HOLE }
  return null
}

const cableNote = (hole: Hole | null): string =>
  hole
    ? `Pasacables: un barreno de ${CABLE_HOLE} mm en la cubierta, a ${Math.round(hole.z!)} mm de la orilla de atrás y a ${Math.round(hole.x!)} mm de la izquierda. Se hace con broca sierra.`
    : 'No cupo un pasacables en la cubierta: lo que va debajo ocupa todo el largo.'

export function buildTable(plan: TablePlan, catalog: Catalog): { design: Design; notes: string[] } {
  const l = layoutOf(plan, catalog)
  const rounds = topRounds(l)
  const top = l.panel({ id: 'top', name: 'Cubierta', role: 'top', normal: 'y', x: extent(ref('furniture.x0'), ref('furniture.x1')), y: endAt(ref('furniture.y1')), z: extent(ref('furniture.z0'), ref('furniture.z1')), load: LOAD[plan.use], edges: ['front', 'back', 'left', 'right'], ...(rounds.length ? { rounds } : {}) })
  const box = l.pedestal ? pedestalBox(l, l.pedestal) : null
  // The open part between the ends, or between the pedestal and the far end.
  const open: Open = [l.pedestal === 'left' && box ? box.bound : endBound(l, 'left'), l.pedestal === 'right' && box ? box.bound : endBound(l, 'right')]
  const tied = aprons(l, open)
  const held = supports(l, open)
  const shelf = lowShelf(l, open, held.middleLegs)
  const low = stretchers(l)

  const pieces = [top, ...ends(l), ...(box?.pieces ?? []), ...tied.pieces, ...held.pieces, ...shelf.pieces, ...low.pieces]
  const design = wholeMillimetres({ schema: 1, name: plan.name, dimensions: { ...plan.dimensions }, wallAnchored: false, notes: '', pieces, joints: tied.joints, kind: TABLE_KIND[plan.use] }, catalog)
  const placed = addDrawers(design, box?.drawers ?? [], catalog)
  const opened = withPulls(placed.design, pedestalPulls(plan), catalog)
  const hole = passesCables(plan) ? topHole(opened.design, catalog) : null
  const holed = hole ? { ...opened.design, pieces: opened.design.pieces.map((p) => (p.id === 'top' ? { ...p, holes: [hole] } : p)) } : opened.design
  const notes = [...shelf.notes, ...low.notes, ...placed.notes, ...opened.notes, ...legStyleNote(styledLegs(placed.design.pieces)), ...leanNote(l), ...roundsNote(plan, rounds.length), ...(passesCables(plan) ? [cableNote(hole)] : [])]
  return { design: withEdges(knockDown(completeJoints(holed, catalog), plan.assembly, catalog, blockOf(l)), plan.edges), notes }
}
