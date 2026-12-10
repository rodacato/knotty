import { FURNITURE_KINDS, type FurnitureKind, type FurniturePlan, type PlanOf } from '../../src/domain/furniture/modules/plan'
import { benchBeds } from './bed'
import { benchCabinets } from './cabinet'
import { benchShoeRacks } from './shoeRack'
import { benchTables } from './table'

export { benchBeds, benchCabinets, benchShoeRacks, benchTables }

/** Every variant the bench builds with no expert, per furniture kind, in MODULES order: any that comes out invalid or with findings is a bug in Knotty. */
export const BENCH_VARIANTS: { [K in FurnitureKind]: () => [string, PlanOf<K>][] } = {
  bed: benchBeds,
  table: benchTables,
  shoeRack: benchShoeRacks,
  cabinet: benchCabinets,
}

/** Bench variants for a single furniture kind. */
export const benchVariantsOf = <K extends FurnitureKind>(kind: K): [string, PlanOf<K>][] => BENCH_VARIANTS[kind]()

const entriesOf = <K extends FurnitureKind>(kind: K): { kind: K; name: string; plan: PlanOf<K> }[] =>
  BENCH_VARIANTS[kind]().map(([name, plan]) => ({ kind, name, plan }))

/** Every bench variant across all furniture kinds, in MODULES order. */
export function allBenchVariants(): { kind: FurnitureKind; name: string; plan: FurniturePlan }[] {
  return FURNITURE_KINDS.flatMap((kind) => entriesOf(kind))
}
