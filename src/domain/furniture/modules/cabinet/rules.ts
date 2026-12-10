import { DEFAULT_THICKNESS, LEG_INSET, LEG_WIDTH, MIN_CARCASS_HEIGHT, MIN_COLUMN_CLEAR, outsideRules } from '../common'
import type { PlanRule } from '../module'
import {
  builtRange,
  doorsIn,
  hangs,
  hasOverlays,
  leafCells,
  mixesWith,
  passesCables,
  shares,
  toppedByLid,
  type CabinetConstruction,
  type CabinetPlan,
  type PlanCell,
  type PlanColumn,
} from './schema'

/** The legs take height from the box above them: what is left must still hold a bottom, a top and an opening. */
const carcassFits = (plan: CabinetPlan) => plan.base !== 'legs' || plan.dimensions.height - plan.legHeight >= MIN_CARCASS_HEIGHT
/** The front and back legs of a corner, each set in from its edge, with a side apron between them. */
const LEGS_DEPTH = 2 * (LEG_INSET + LEG_WIDTH)
const legsFit = (plan: CabinetPlan) => plan.base !== 'legs' || plan.dimensions.depth - (hasOverlays(plan) ? DEFAULT_THICKNESS : 0) > LEGS_DEPTH
/** Every column leaves `MIN_COLUMN_CLEAR` between its boards, those inside a split cell too: a divider takes half its thickness from the column on each side. Boards are taken as 18 mm, as the other rules of the plan do. */
const columnsClear = (columns: PlanColumn[], inner: number): boolean => {
  const edges = shares(columns.map((c) => c.width))
  return columns.every((column, i) => {
    const dividers = (i > 0 ? 0.5 : 0) + (i < columns.length - 1 ? 0.5 : 0)
    const clear = (edges[i] - (edges[i - 1] ?? 0)) * inner - dividers * DEFAULT_THICKNESS
    return clear >= MIN_COLUMN_CLEAR && column.cells.every((cell) => !cell.columns || columnsClear(cell.columns, clear))
  })
}
const columnsFit = (plan: CabinetPlan) => columnsClear(plan.columns, plan.dimensions.width - 2 * DEFAULT_THICKNESS)
/** A void goes at the bottom or the top of its column, one at each end at most; some column reaches the floor and some the top, or nothing holds the rest. */
export const voidsFit = (plan: CabinetPlan) => {
  const ranges = plan.columns.map(builtRange)
  return ranges.every((r) => r.count > 0 && r.count === r.hi - r.lo + 1 && r.lo <= 1 && r.last - r.hi <= 1) && ranges.some((r) => r.lo === 0) && ranges.some((r) => r.hi === r.last)
}
/** A split cell has at least two columns and is not a void; inside it there are no voids. */
const nestedFit = (columns: PlanColumn[], outer: boolean): boolean =>
  columns.every((c) => c.cells.length > 0 && c.cells.every((cell) => (cell.columns ? cell.content !== 'void' && cell.columns.length >= 2 && nestedFit(cell.columns, false) : outer || cell.content !== 'void')))
export const nestingFits = (plan: CabinetPlan) => nestedFit(plan.columns, true)
/** A back of its own goes in a cell that holds something: not in a void, not in a split cell, whose own columns say it. */
const backsInPlace = (columns: PlanColumn[]): boolean => columns.every((c) => c.cells.every((cell) => (cell.back === undefined || (!cell.columns && cell.content !== 'void')) && (!cell.columns || backsInPlace(cell.columns))))
const backsFit = (plan: CabinetPlan) => backsInPlace(plan.columns)
const behindDoors = (build: CabinetConstruction, columns: PlanColumn[]): boolean =>
  columns.every((c) => c.cells.every((cell) => !cell.columns || ((cell.content !== 'door' || doorsIn(build, cell) !== 'sliding' || leafCells(cell.columns).every((inner) => inner.content === 'open')) && behindDoors(build, cell.columns))))
const slidingFits = (plan: CabinetPlan) => behindDoors(plan.construction, plan.columns)
/** Whether leaves slide along that end of the cell: its own, or those of a cell at that end of one of its columns. */
const slidesAt = (build: CabinetConstruction, cell: PlanCell, end: 0 | -1): boolean =>
  (cell.content === 'door' && doorsIn(build, cell) === 'sliding') || !!cell.columns?.some((c) => !!c.cells.at(end) && slidesAt(build, c.cells.at(end)!, end))
/** Sliding leaves over sliding leaves would groove the board between them from both faces, on the same lines: under a quarter of it would be left. */
const tracksApart = (build: CabinetConstruction, columns: PlanColumn[]): boolean =>
  columns.every((c) => c.cells.every((cell, i) => !(i + 1 < c.cells.length && slidesAt(build, cell, -1) && slidesAt(build, c.cells[i + 1], 0)) && (!cell.columns || tracksApart(build, cell.columns))))
const slidingApart = (plan: CabinetPlan) => tracksApart(plan.construction, plan.columns)
/** A cell's doors go their own way only as `mixesWith` allows. */
const leafOrSplit = (columns: PlanColumn[]): PlanCell[] => columns.flatMap((c) => c.cells.flatMap((cell) => [cell, ...(cell.columns ? leafOrSplit(cell.columns) : [])]))
const doorsMix = (plan: CabinetPlan) => leafOrSplit(plan.columns).every((cell) => cell.own?.doors === undefined || cell.own.doors === plan.construction.doors || cell.own.doors === mixesWith(plan.construction))
const rodsInPlace = (columns: PlanColumn[]): boolean => columns.every((c) => c.cells.every((cell) => (!cell.rod || hangs(cell)) && (!cell.columns || rodsInPlace(cell.columns))))
const rodsFit = (plan: CabinetPlan) => rodsInPlace(plan.columns)
const cablesInPlace = (columns: PlanColumn[]): boolean => columns.every((c) => c.cells.every((cell) => (!cell.cable || passesCables(cell)) && (!cell.columns || cablesInPlace(cell.columns))))
const cablesFit = (plan: CabinetPlan) => cablesInPlace(plan.columns)
/** A chest's lid lifts into the cell over it: that cell is open, and not split, or the lid has nowhere to go. */
export const lidRoom = (column: PlanColumn, j: number) => column.cells[j + 1]?.content === 'open' && !column.cells[j + 1].columns
const chestsInPlace = (columns: PlanColumn[], lidded: boolean): boolean =>
  columns.every((c) => c.cells.every((cell, j) => (cell.columns ? chestsInPlace(cell.columns, false) : cell.content !== 'chest' || lidRoom(c, j) || (lidded && j === c.cells.length - 1))))
export const chestsFit = (plan: CabinetPlan) => chestsInPlace(plan.columns, toppedByLid(plan))
/** Chests in place only with the top as their lid, and fingers that would hold that top shut. */
const lidOpens = (plan: CabinetPlan) => plan.construction.top !== 'fingers' || chestsFit(plan) || !chestsFit({ ...plan, construction: { ...plan.construction, top: 'between' } })

export const CHESTS_MISPLACED = 'Un baúl va debajo de un hueco abierto, por donde abre su tapa, o hasta arriba en todas las columnas, con la cubierta como tapa; si no, queda tapado.'
const CABLES_MISPLACED = 'Un pasacables va en un hueco abierto o detrás de puertas, sin dividir: no en un cajón, un baúl ni un hueco tapado.'
const RODS_MISPLACED = 'Un tubo para colgar va en un hueco abierto o detrás de puertas, sin dividir: no en un cajón, un baúl ni un hueco tapado.'
const DOORS_MIXED = 'Sobrepuestas o embutidas se elige para todo el mueble: un hueco solo cambia entre abatibles y corredizas.'
const SLIDING_MISPLACED = 'Detrás de unas puertas corredizas solo van huecos abiertos, con sus repisas: ni cajones ni más puertas.'
const SLIDING_STACKED = 'Dos huecos con puertas corredizas no van uno sobre otro: las ranuras de arriba y de abajo caen en el mismo tablero y casi lo atraviesan. Deja un hueco abierto entre los dos o cambia las puertas de uno.'
const COLUMN_TOO_NARROW = `No cupo: una columna quedaría con menos de ${MIN_COLUMN_CLEAR} mm libres, y ahí no entra una mano. Quita una columna o haz el mueble más ancho.`
const BACKS_MISPLACED = 'Solo un hueco con algo dice si lleva trasera: no uno vacío ni uno dividido en columnas, que lo dicen las suyas.'
export const NESTING_MISPLACED = 'Un hueco dividido en columnas lleva al menos dos y ninguna vacía; dentro de él no hay huecos vacíos.'
export const VOIDS_MISPLACED = 'Un hueco vacío va abajo o arriba de su columna, uno por extremo, y al menos una columna llega al piso y otra al techo.'
const LEGS_TOO_SHALLOW = `No cupo: con patas el mueble pide más de ${LEGS_DEPTH} mm de fondo, o de ${LEGS_DEPTH + DEFAULT_THICKNESS} con frentes sobrepuestos; hazlo más hondo o cambia la base.`
const LID_HELD_SHUT = 'Con un baúl hasta arriba la cubierta es su tapa, y unida con dedos no abre: elige otra unión para la cubierta.'
const CARCASS_TOO_LOW = `No cupo: con esas patas la caja queda de menos de ${MIN_CARCASS_HEIGHT} mm; baja las patas o sube el alto del mueble.`

export const cabinetRules: PlanRule<CabinetPlan>[] = [
  ...outsideRules<CabinetPlan>(),
  { holds: carcassFits, message: CARCASS_TOO_LOW, path: ['legHeight'] },
  { holds: legsFit, message: LEGS_TOO_SHALLOW, path: ['dimensions', 'depth'] },
  { holds: columnsFit, message: COLUMN_TOO_NARROW, path: ['columns'] },
  { holds: voidsFit, message: VOIDS_MISPLACED, path: ['columns'] },
  { holds: nestingFits, message: NESTING_MISPLACED, path: ['columns'] },
  { holds: backsFit, message: BACKS_MISPLACED, path: ['columns'] },
  { holds: slidingFits, message: SLIDING_MISPLACED, path: ['columns'] },
  { holds: slidingApart, message: SLIDING_STACKED, path: ['columns'] },
  { holds: doorsMix, message: DOORS_MIXED, path: ['columns'] },
  { holds: lidOpens, message: LID_HELD_SHUT, path: ['construction', 'top'] },
  { holds: chestsFit, message: CHESTS_MISPLACED, path: ['columns'] },
  { holds: rodsFit, message: RODS_MISPLACED, path: ['columns'] },
  { holds: cablesFit, message: CABLES_MISPLACED, path: ['columns'] },
]
