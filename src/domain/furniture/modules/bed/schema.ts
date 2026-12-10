import { z } from 'zod'
import { MATTRESSES, MattressSize } from '../../../design/kind'
import { Pulls } from '../../../design/schema'
import { Assembly } from '../assembly'
import { DEFAULT_THICKNESS, LEG_HEIGHT, LEG_HEIGHT_RANGE, MIN_CARCASS_HEIGHT, measureRules } from '../common'
import { EDGE_BANDING, EdgeBanding } from '../edgeBanding'
import { DEFAULT_FINGERS, FINGERS_RANGE } from '../fingerJoints'
import { pullFor } from '../fronts'
import { LEG_STYLE, LegStyle } from '../legs'
import type { Labels, PlanRule } from '../module'

// A bed from its ficha: mattress, base height, drawers and headboard. Knotty builds every piece, as with a cabinet.
// The bed lies along x with the headboard at x0; seen from the foot, its left side is z1 and its right side z0.

/** The most drawers a side of the base takes. */
export const MAX_DRAWERS_PER_SIDE = 4
export const MATTRESS_SIZES = Object.entries(MATTRESSES)
  .map(([name, [width, length]]) => `${name} ${width / 10} × ${length / 10}`)
  .join(', ')

export const LEG_HEIGHT_MESSAGE = `Las patas miden entre ${LEG_HEIGHT_RANGE.min} y ${LEG_HEIGHT_RANGE.max} mm.`

/** Room around the mattress so it goes in and comes out. */
export const MATTRESS_PLAY = 20
/** A closed stretch of side shorter than this leaves too little joint for two screws. */
export const MIN_CLOSED_STRETCH = 120
/** As wide as a drawer gets to fill its side: past it, the platform over the drawer bends more than it should. */
export const WIDEST_DRAWER = 640
/** The pillow-level compartment of a storage headboard. */
export const COMPARTMENT = 280
/** Past this, the platform does not fit one sheet across and goes in two halves over the spine. */
export const ONE_SHEET = 1200
export const HEAD_SHELF_LOAD = 'medium'
/** A bookcase or storage headboard the expert left without depth gets the usual one. */
export const HEADBOARD_DEPTH = 250

export const BedPlan = z.object({
  kind: z.literal('bed'),
  name: z.string().describe('Name of the furniture for the person, in Spanish: "Cama individual con cajones"'),
  mattress: MattressSize.describe(`Mattress size: ${MATTRESS_SIZES} cm`),
  material: z.string().describe('Plywood id, usually "T18"'),
  height: z.number().positive().describe('Base height in mm, from the floor to where the mattress rests; usually 300–450'),
  legs: z
    .enum(['none', 'legs'])
    .default('none')
    .describe('none: the frame stands on the floor; legs: the frame is raised on four legs at the corners, and more along the length if it is long. Not with drawers: their bench needs the plinth'),
  legHeight: z
    .number()
    .min(LEG_HEIGHT_RANGE.min, LEG_HEIGHT_MESSAGE)
    .max(LEG_HEIGHT_RANGE.max, LEG_HEIGHT_MESSAGE)
    .default(LEG_HEIGHT)
    .describe(`Leg height in mm with legs, ${LEG_HEIGHT_RANGE.min}–${LEG_HEIGHT_RANGE.max}; inside the base height, the frame keeps ${MIN_CARCASS_HEIGHT}+`),
  legStyle: LegStyle.optional().describe(LEG_STYLE),
  drawers: z.object({
    side: z.enum(['none', 'left', 'right', 'both']).describe('Which side they open on, seen from the foot of the bed: none, left, right or both'),
    count: z.number().int().min(0).max(MAX_DRAWERS_PER_SIDE).describe('How many drawers per side; 0 if there are none'),
    position: z.enum(['head', 'center', 'foot']).describe('If they do not fill the whole length, where they gather: head, center or foot'),
    mount: z.enum(['inset', 'overlay']).optional().describe('overlay: fronts cover the dividers'),
    style: z.enum(['flat', 'grooved']).optional(),
    pulls: Pulls.optional().describe('absent: notch if inset'),
    corners: z.enum(['screwed', 'fingers']).optional().describe('Of the drawer boxes'),
    fingers: z.number().int().min(FINGERS_RANGE.min).max(FINGERS_RANGE.max).optional().describe(`Per corner; default ${DEFAULT_FINGERS}`),
  }),
  headboard: z.object({
    style: z.enum(['none', 'plain', 'bookcase', 'storage', 'daybed']).describe('none: no headboard; plain: a flat board; bookcase: a bookcase with shelves; storage: a closed compartment at pillow height with shelves above; daybed: a sofa by day, a backrest along the side without drawers and an arm at each end, all as high as the headboard, with no legs'),
    height: z.number().positive().describe('Total headboard height from the floor in mm; usually 900–1200'),
    depth: z.number().nonnegative().describe('Depth of the bookcase or compartment in mm; usually 200–300. It does not count for a plain headboard or none: 0'),
    shelves: z.number().int().nonnegative().describe('Shelves in the bookcase or above the compartment'),
    cap: z.boolean().optional().describe('A cap board on top'),
    arms: z.enum(['square', 'sloped']).optional().describe('Daybed arms: square (default), or sloped, the top front corner sawn off'),
  }),
  platform: z.enum(['panel', 'slats']).optional().describe('Under the mattress: panel (default), a plywood board; slats, boards across the bed, screwed down'),
  lip: z.boolean().optional().describe('A lip that keeps the mattress in'),
  assembly: Assembly.optional().describe('glued (default); bolts or cams: no glue, comes apart to move'),
  edges: EdgeBanding.optional().describe(EDGE_BANDING),
})
export type BedPlan = z.infer<typeof BedPlan>

export const hasDrawers = (plan: BedPlan) => plan.drawers.side !== 'none' && plan.drawers.count > 0
/** The legs take height from the frame above them: what is left must still hold the platform and its rails. */
export const frameFits = (plan: BedPlan) => plan.legs !== 'legs' || plan.height - plan.legHeight >= MIN_CARCASS_HEIGHT
/** Over the base, a bookcase or storage headboard holds its floor and top, the compartment, the cap, and each shelf with a gap no thinner than it. */
export const headboardRoom = (plan: BedPlan) => (plan.headboard.style === 'storage' ? COMPARTMENT : 0) + (2 + (plan.headboard.cap ? 1 : 0) + 2 * plan.headboard.shelves) * DEFAULT_THICKNESS
export const headboardFits = (plan: BedPlan) => (plan.headboard.style !== 'bookcase' && plan.headboard.style !== 'storage') || plan.headboard.height - plan.height >= headboardRoom(plan)
const HEADBOARD_TOO_LOW = 'No cupo: la cabecera queda muy baja para lo que lleva arriba de la base; súbela, quítale repisas o hazla lisa.'
/** A flat headboard, or a daybed's arms and backrest, no higher than the base would be built level with the platform: nothing to lean on. */
export const headboardRises = (plan: BedPlan) => (plan.headboard.style !== 'plain' && plan.headboard.style !== 'daybed') || plan.headboard.height > plan.height
const HEADBOARD_UNDER_BASE = 'No cupo: la cabecera no sube de la base; súbela o quítala.'
const FRAME_TOO_LOW = `No cupo: con esas patas el marco de la cama queda de menos de ${MIN_CARCASS_HEIGHT} mm; baja las patas o sube el alto de la base.`
const LEGS_WITH_DRAWERS = 'No cupo: una cama con cajones no lleva patas, el zoclo sostiene el banco de cajones.'
const DAYBED_DRAWERS = 'No cupo: una cama de día lleva el respaldo del lado sin cajones; pon los cajones de un solo lado.'
const DAYBED_LEGS = 'No cupo: una cama de día no lleva patas, los brazos y el respaldo llegan al piso.'
export const isDaybed = (plan: BedPlan) => plan.headboard.style === 'daybed'
/** The side the backrest of a daybed goes on: the one without drawers, the right when neither has them. */
export const backSide = (plan: BedPlan): 'left' | 'right' => (plan.drawers.side === 'right' && plan.drawers.count > 0 ? 'left' : 'right')

export type Edge = 'left' | 'right' | 'head' | 'foot'
/** The edges of the platform the mattress could slide off: those no headboard, arm or backrest closes. */
export function lipEdges(plan: BedPlan): Edge[] {
  if (!plan.lip) return []
  if (isDaybed(plan)) return [backSide(plan) === 'left' ? 'right' : 'left']
  return plan.headboard.style === 'none' ? ['left', 'right', 'head', 'foot'] : ['left', 'right', 'foot']
}
/** How the drawers are built, with what an absent choice means. */
export const drawerBuild = ({ drawers: d }: BedPlan) => ({ mount: d.mount ?? 'inset', style: d.style ?? 'flat', pulls: pullFor(d.pulls, d.mount ?? 'inset'), corners: d.corners ?? 'screwed', fingers: d.fingers ?? DEFAULT_FINGERS })
export const headboardDepth = (plan: BedPlan, t: number) => (plan.headboard.style === 'none' ? 0 : plan.headboard.style === 'plain' || plan.headboard.style === 'daybed' ? t : plan.headboard.depth || HEADBOARD_DEPTH)

export const bedRules: PlanRule<BedPlan>[] = [
  ...measureRules<BedPlan>([{ path: ['height'], noun: 'El alto de la base', get: (p) => p.height }]),
  { holds: frameFits, message: FRAME_TOO_LOW, path: ['legHeight'] },
  { holds: headboardFits, message: HEADBOARD_TOO_LOW, path: ['headboard', 'height'] },
  { holds: headboardRises, message: HEADBOARD_UNDER_BASE, path: ['headboard', 'height'] },
  { holds: (plan) => plan.legs !== 'legs' || !hasDrawers(plan), message: LEGS_WITH_DRAWERS, path: ['legs'] },
  { holds: (plan) => !isDaybed(plan) || !(plan.drawers.side === 'both' && plan.drawers.count > 0), message: DAYBED_DRAWERS, path: ['drawers', 'side'] },
  { holds: (plan) => !isDaybed(plan) || plan.legs !== 'legs', message: DAYBED_LEGS, path: ['legs'] },
]

export const BED_LABELS = {
  mattress: {
    individual: { option: 'Individual', phrase: 'colchón individual' },
    matrimonial: { option: 'Matrimonial', phrase: 'colchón matrimonial' },
    queen: { option: 'Queen', phrase: 'colchón queen' },
    king: { option: 'King', phrase: 'colchón king' },
  } satisfies Labels<MattressSize>,
  drawerSide: {
    none: { option: 'Sin cajones', phrase: 'sin cajones' },
    left: { option: 'Izquierda', phrase: 'cajones del lado izquierdo' },
    right: { option: 'Derecha', phrase: 'cajones del lado derecho' },
    both: { option: 'Los dos', phrase: 'cajones de los dos lados' },
  } satisfies Labels<BedPlan['drawers']['side']>,
  drawerPosition: {
    head: { option: 'Cabecera', phrase: 'hacia la cabecera' },
    center: { option: 'Centro', phrase: 'al centro' },
    foot: { option: 'Pie', phrase: 'hacia el pie' },
  } satisfies Labels<BedPlan['drawers']['position']>,
  legs: {
    none: { option: 'Sin patas', phrase: 'sin patas' },
    legs: { option: 'Patas', phrase: 'con patas' },
  } satisfies Labels<BedPlan['legs']>,
  headboard: {
    none: { option: 'Sin cabecera', phrase: 'sin cabecera' },
    plain: { option: 'Lisa', phrase: 'cabecera lisa' },
    bookcase: { option: 'Librero', phrase: 'cabecera librero' },
    storage: { option: 'Compartimento', phrase: 'cabecera con compartimento' },
    daybed: { option: 'De día', phrase: 'respaldo y brazos de cama de día' },
  } satisfies Labels<BedPlan['headboard']['style']>,
  platform: {
    panel: { option: 'Tablero', phrase: 'base de tablero' },
    slats: { option: 'Tablillas', phrase: 'base de tablillas' },
  } satisfies Labels<NonNullable<BedPlan['platform']>>,
  arms: {
    square: { option: 'Rectos', phrase: 'brazos rectos' },
    sloped: { option: 'En diagonal', phrase: 'brazos con el frente en diagonal' },
  } satisfies Labels<NonNullable<BedPlan['headboard']['arms']>>,
  drawerMount: {
    inset: { option: 'Embutidos', phrase: 'frentes embutidos' },
    overlay: { option: 'Sobrepuestos', phrase: 'frentes sobrepuestos' },
  } satisfies Labels<NonNullable<BedPlan['drawers']['mount']>>,
  drawerStyle: {
    flat: { option: 'Lisos', phrase: 'frentes lisos' },
    grooved: { option: 'Ranurados', phrase: 'frentes ranurados' },
  } satisfies Labels<NonNullable<BedPlan['drawers']['style']>>,
  pulls: {
    none: { option: 'Ninguna', phrase: 'sin jaladeras' },
    notch: { option: 'Muesca', phrase: 'muesca para abrir' },
    handle: { option: 'Jaladera', phrase: 'con jaladeras' },
  } satisfies Labels<Pulls>,
  drawerCorners: {
    screwed: { option: 'Atornilladas', phrase: 'esquinas del cajón atornilladas' },
    fingers: { option: 'De dedos', phrase: 'esquinas del cajón de dedos' },
  } satisfies Labels<NonNullable<BedPlan['drawers']['corners']>>,
}
