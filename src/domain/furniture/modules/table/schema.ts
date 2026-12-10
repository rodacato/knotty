import { z } from 'zod'
import type { DesignKind } from '../../../design/kind'
import { Pulls, type Piece } from '../../../design/schema'
import { cite, noReference, STRUCTURE, type Source } from '../../../sources'
import { Assembly } from '../assembly'
import { DEFAULT_THICKNESS, LEG_WIDTH, outsideRules } from '../common'
import { EDGE_BANDING, EdgeBanding } from '../edgeBanding'
import { pullFor } from '../fronts'
import { LEANING_LEG_STYLE, LeaningLegStyle } from '../legs'
import type { Labels, PlanRule } from '../module'

// A table or a desk from its ficha: a top on two panel ends or on four legs, tied by aprons, with cleats under the top and, on a desk, a drawer pedestal.

/** The most drawers a desk pedestal takes. */
export const MAX_PEDESTAL_DRAWERS = 4

export const TablePlan = z.object({
  kind: z.literal('table'),
  use: z.enum(['dining', 'coffee', 'side', 'desk', 'standing', 'seat']).describe('dining: dining table; coffee: coffee table; side: side table or nightstand; desk: desk to sit at; standing: work surface to stand at, a workbench or a standing desk; seat: a stool or a bench with no back, its top is sat on'),
  name: z.string().describe('Name of the furniture for the person, in Spanish: "Escritorio con cajonera", "Mesa de centro"'),
  material: z.string().describe('Plywood id, usually "T18"'),
  dimensions: z.object({ width: z.number().positive(), height: z.number().positive(), depth: z.number().positive() }).describe('Outside length (width), height and depth in mm'),
  overhang: z.number().nonnegative().describe('How far the top sticks out past the sides, in mm; 0 if the sides reach the edge'),
  shelf: z.boolean().describe('Low shelf between the sides (coffee and side tables, workbenches); a desk has none, it gets in the way of the legs'),
  pedestal: z.object({
    side: z.enum(['none', 'left', 'right']).describe('Which side the pedestal goes on, seen from the front of the desk'),
    drawers: z.number().int().min(0).max(MAX_PEDESTAL_DRAWERS).describe('How many drawers the pedestal has; 0 if there is none'),
    pulls: Pulls.optional().describe('How its drawer fronts are opened: none, notch or handle; absent: notch'),
  }),
  legs: z.enum(['panel', 'legs']).default('panel').describe('panel: two panel ends; legs: four straight legs from floor to top with an apron all round (the pedestal side keeps its panel); the height of the table is the length of the legs'),
  legStyle: LeaningLegStyle.optional().describe(LEANING_LEG_STYLE),
  stretcher: z.enum(['none', 'ends', 'h']).optional().describe('Low stretcher between the legs: none (default); ends: front leg to back leg at each end; h: those and a long one joining them. Not with a shelf; no h on a desk'),
  corners: z.enum(['square', 'rounded']).optional().describe('Corners of the top; rounded only where it overhangs'),
  cable: z.boolean().optional().describe('A cable hole through the top of a desk'),
  assembly: Assembly.optional().describe('glued (default); bolts or cams: no glue, comes apart to move'),
  edges: EdgeBanding.optional().describe(EDGE_BANDING),
})
export type TablePlan = z.infer<typeof TablePlan>

export const TABLE_LABELS = {
  /** `name` is what each use is called. */
  use: {
    dining: { option: 'Comedor', name: 'Mesa de comedor' },
    coffee: { option: 'Centro', name: 'Mesa de centro' },
    side: { option: 'Lateral', name: 'Mesa lateral' },
    desk: { option: 'Escritorio', name: 'Escritorio' },
    standing: { option: 'De pie', name: 'Mesa de trabajo' },
    seat: { option: 'Banca', name: 'Banca' },
  } satisfies Record<TablePlan['use'], { option: string; name: string }>,
  pedestal: {
    none: { option: 'Sin cajonera', phrase: 'sin cajonera' },
    left: { option: 'Izquierda', phrase: 'cajonera a la izquierda' },
    right: { option: 'Derecha', phrase: 'cajonera a la derecha' },
  } satisfies Labels<TablePlan['pedestal']['side']>,
  pulls: {
    none: { option: 'Ninguna', phrase: 'cajones sin jaladeras' },
    notch: { option: 'Muesca', phrase: 'cajones con muesca para abrir' },
    handle: { option: 'Jaladera', phrase: 'cajones con jaladera' },
  } satisfies Labels<Pulls>,
  legs: {
    panel: { option: 'Costados de panel', phrase: 'con costados de panel' },
    legs: { option: 'Cuatro patas', phrase: 'con cuatro patas' },
  } satisfies Labels<TablePlan['legs']>,
  stretcher: {
    none: { option: 'Sin travesaño', phrase: 'sin travesaños bajos' },
    ends: { option: 'En los extremos', phrase: 'con un travesaño bajo en cada extremo', hint: 'Une abajo la pata de enfrente con la de atrás, en cada extremo: amarra las patas y deja libre el paso de los pies.' },
    h: { option: 'En H', phrase: 'con travesaños bajos en H', hint: 'Además de los dos de los extremos, un larguero los une por el centro, como una H vista desde arriba.' },
  } satisfies Labels<NonNullable<TablePlan['stretcher']>>,
  corners: {
    square: { option: 'Rectas', phrase: 'cubierta de esquinas rectas' },
    rounded: { option: 'Redondeadas', phrase: 'cubierta de esquinas redondeadas' },
  } satisfies Labels<NonNullable<TablePlan['corners']>>,
}

/** Typical outside measures for each use, in mm, when the person gives none. */
export const TYPICAL_TABLE_DIMENSIONS: Record<TablePlan['use'], TablePlan['dimensions']> = {
  dining: { width: 1500, height: 750, depth: 900 },
  coffee: { width: 1000, height: 420, depth: 550 },
  side: { width: 500, height: 550, depth: 400 },
  desk: { width: 1200, height: 750, depth: 600 },
  standing: { width: 1500, height: 900, depth: 700 },
  // The reference's bench: a seat 450 high and 350 deep (muebles-y-medidas.md §2.2), 1 200 long for two people (estructura.md §7.2).
  seat: { width: 1200, height: 450, depth: 350 },
}

export const APRON = 80
/** On a desk the back apron runs lower: it braces the ends and hides the legs from the front. */
export const MODESTY = 300
export const SHELF_HEIGHT = 120
export const PEDESTAL = 420
/** A low stretcher: how far its underside is from the floor, and the lowest table that keeps as much clear over it as the stretcher is tall. */
export const STRETCHER_RISE = 150
export const STRETCHER_MIN_HEIGHT = STRETCHER_RISE + 3 * APRON + DEFAULT_THICKNESS
/** On a desk the clear is kept under the back apron, which runs lower. */
export const DESK_STRETCHER_MIN_HEIGHT = STRETCHER_RISE + 2 * APRON + MODESTY + DEFAULT_THICKNESS
export const stretcherMinHeight = (plan: TablePlan) => (plan.use === 'desk' ? DESK_STRETCHER_MIN_HEIGHT : STRETCHER_MIN_HEIGHT)
/** Past this inset the ends would stand under the middle of the top, not at its sides. */
export const MAX_END_INSET = 50
export const MAX_OVERHANG = 100
/** The radius a corner of the top is rounded to. */
export const TOP_ROUND = 40

/** What each use is, for the checks by kind of furniture: the design says it, so renaming it does not change them. */
export const TABLE_KIND: Record<TablePlan['use'], DesignKind> = { dining: 'diningTable', coffee: 'coffeeTable', side: 'sideTable', desk: 'desk', standing: 'workbench', seat: 'bench' }
export const TABLE_USE = Object.fromEntries(Object.entries(TABLE_KIND).map(([use, kind]) => [kind, use])) as Partial<Record<DesignKind, TablePlan['use']>>

export const LOAD: Record<TablePlan['use'], Piece['load']> = { dining: 'medium', coffee: 'light', side: 'light', desk: 'medium', standing: 'heavy', seat: 'heavy' }

export const TABLE_SOURCES: Record<string, Source> = {
  MAX_PEDESTAL_DRAWERS: noReference('Module limit: the pedestal supports up to four drawers; not a hardware rating.'),
  APRON: cite(STRUCTURE, '21-mesas-y-escritorios-patas-faldón-y-bamboleo', 'de 80–120 mm de alto'),
  MODESTY: noReference('Construction choice: a 300 mm rear panel. The reference recommends 100–150 mm; this difference still needs craft review.'),
  SHELF_HEIGHT: noReference('Construction choice: the low shelf starts 120 mm above the floor.'),
  PEDESTAL: noReference('Construction choice: a 420 mm pedestal; available legroom is checked separately.'),
  STRETCHER_RISE: noReference('Construction choice: the reference asks a stool for stretchers and a footrest (muebles-y-medidas.md §1.3) and a workbench for low stretchers, and gives no height; 150 clears a broom and a shoe, the height Knotty gives legs under a box. Its section is the apron\'s.'),
  MAX_END_INSET: noReference('Module limit: supports are inset at most 50 mm from the ends.'),
  MAX_OVERHANG: noReference('Form limit: the reference gives no most for a top past its supports; 100 mm is what the panel would leave unsupported in 18 mm, and no ficha passes 80. A saved plan with more still opens.'),
  TOP_ROUND: noReference('Construction choice: a radius the size of a jar lid, easy to mark and to saw; the reference only asks 3 mm or more on corners a child can reach.'),
}

export const isDesk = (plan: TablePlan) => plan.use === 'desk'

/** How the plan opens the drawers of its pedestal, whose fronts sit inside their openings. */
export const pedestalPulls = (plan: TablePlan): Pulls => pullFor(plan.pedestal.pulls, 'inset')

/** The low stretchers a table is built with: none on panel ends, under a low shelf or where they do not fit under the apron; a desk takes no long one, it is where the feet go. */
export function stretcherOf(plan: TablePlan): NonNullable<TablePlan['stretcher']> {
  const asked = plan.legs === 'legs' ? (plan.stretcher ?? 'none') : 'none'
  if (plan.shelf || plan.dimensions.height < stretcherMinHeight(plan)) return 'none'
  return asked === 'h' && plan.use === 'desk' ? 'ends' : asked
}

/** Cables come up through the top of what is worked at. */
export const passesCables = (plan: TablePlan) => !!plan.cable && (plan.use === 'desk' || plan.use === 'standing')

/** A plan saved before its rules, as what was built from it: a pedestal that never got drawn, a shelf or the long stretcher a desk does not take, is not part of the furniture. */
export function settleTable(plan: TablePlan): TablePlan {
  const built = plan.use === 'desk' && plan.pedestal.side !== 'none' && plan.pedestal.drawers > 0
  const noPedestal = plan.pedestal.side === 'none' && plan.pedestal.drawers === 0
  const noShelf = plan.use !== 'desk' || !plan.shelf
  const noLong = plan.use !== 'desk' || plan.stretcher !== 'h'
  if ((built || noPedestal) && noShelf && noLong) return plan
  const desk = plan.use === 'desk'
  return { ...plan, pedestal: built ? plan.pedestal : { side: 'none', drawers: 0 }, shelf: desk ? false : plan.shelf, ...(noLong ? {} : { stretcher: 'ends' as const }) }
}

/** The same table for another use, without what that use does not take; its name follows only while it is the plain name of its use, so a name of its own stays. */
export function tableForUse(plan: TablePlan, use: TablePlan['use']): TablePlan {
  if (use === plan.use) return plan
  const name = plan.name === TABLE_LABELS.use[plan.use].name ? TABLE_LABELS.use[use].name : plan.name
  return settleTable({ ...plan, use, name })
}

/** The front and back legs of an end, each as far in as the top sticks out, with an apron between them. */
const legsDepth = (plan: TablePlan) => 2 * LEG_WIDTH + Math.min(plan.overhang, MAX_END_INSET) * (plan.use === 'desk' ? 1 : 2)
const legsFit = (plan: TablePlan) => plan.legs !== 'legs' || plan.dimensions.depth > legsDepth(plan)
/** A stretcher asked where it shows: on panel ends the plan keeps it and builds none, as it does a leg style. */
const asksStretcher = (plan: TablePlan) => plan.legs === 'legs' && (plan.stretcher ?? 'none') !== 'none'
const LEGS_TOO_SHALLOW = 'No cupo: las patas del frente y las de atrás no caben en ese fondo; hazla más honda, quítale vuelo a la cubierta o cámbiala a costados.'

export const tableRules: PlanRule<TablePlan>[] = [
  ...outsideRules<TablePlan>('El largo'),
  { holds: (p) => p.use === 'desk' || (p.pedestal.side === 'none' && p.pedestal.drawers === 0), message: 'Solo un escritorio lleva cajonera. Para este uso, elige sin cajonera y cero cajones.', path: ['pedestal'] },
  { holds: (p) => (p.pedestal.side === 'none') === (p.pedestal.drawers === 0), message: 'Una cajonera necesita lado y al menos un cajón; sin cajonera, el número de cajones debe ser cero.', path: ['pedestal', 'drawers'] },
  { holds: (p) => p.use !== 'desk' || !p.shelf, message: 'Un escritorio no lleva repisa baja: estorba las piernas.', path: ['shelf'] },
  { holds: legsFit, message: LEGS_TOO_SHALLOW, path: ['dimensions', 'depth'] },
  { holds: (p) => !asksStretcher(p) || !p.shelf, message: 'La repisa baja ya ocupa el lugar del travesaño bajo: quita uno de los dos.', path: ['stretcher'] },
  { holds: (p) => !asksStretcher(p) || p.use === 'desk' || p.dimensions.height >= STRETCHER_MIN_HEIGHT, message: `El travesaño bajo no cabe bajo el faldón en una mesa de menos de ${STRETCHER_MIN_HEIGHT} mm de alto.`, path: ['stretcher'] },
  { holds: (p) => !asksStretcher(p) || p.use !== 'desk' || p.dimensions.height >= DESK_STRETCHER_MIN_HEIGHT, message: `El travesaño bajo no cabe bajo el faldón trasero en un escritorio de menos de ${DESK_STRETCHER_MIN_HEIGHT} mm de alto.`, path: ['stretcher'] },
  { holds: (p) => !asksStretcher(p) || p.stretcher !== 'h' || p.use !== 'desk', message: 'Un escritorio no lleva el larguero de la H: estorba los pies. Deja los travesaños solo en los extremos.', path: ['stretcher'] },
  { holds: (p) => !asksStretcher(p) || p.stretcher !== 'h' || p.dimensions.depth >= legsDepth(p) + 3 * DEFAULT_THICKNESS, message: 'El larguero de la H no cabe entre las patas del frente y las de atrás en ese fondo: deja los travesaños solo en los extremos.', path: ['stretcher'] },
]
