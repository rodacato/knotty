import { z } from 'zod'
import type { DesignKind } from '../../design/kind'
import type { Design } from '../../design/schema'
import type { Catalog } from '../../materials/catalog'
import { BedPlan, bedModule } from './bed'
import { CabinetPlan, cabinetModule } from './cabinet'
import type { FurnitureModule } from './module'
import { ShoeRackPlan, shoeRackModule } from './shoeRack'
import { TablePlan, tableModule } from './table'

// The ficha of any piece of furniture Knotty builds by itself, and the module that knows each kind.

const PlanByKind = z.discriminatedUnion('kind', [CabinetPlan, BedPlan, TablePlan, ShoeRackPlan])
export type FurniturePlan = z.infer<typeof PlanByKind>
export type FurnitureKind = FurniturePlan['kind']
export type PlanOf<K extends FurnitureKind> = Extract<FurniturePlan, { kind: K }>

const RAW_MODULES = { bed: bedModule, table: tableModule, shoeRack: shoeRackModule, cabinet: cabinetModule } satisfies Record<FurnitureKind, unknown>
export type ExpertOf<K extends FurnitureKind> = (typeof RAW_MODULES)[K] extends FurnitureModule<PlanOf<K>, infer E> ? E : PlanOf<K>

/** One module per kind, in the order the bench shows them; the type fails to compile if a kind has none. */
export const MODULES: { [K in FurnitureKind]: FurnitureModule<PlanOf<K>, ExpertOf<K>> } = RAW_MODULES

/** A plan of any kind, holding the rules its module sets between its fields. */
export const FurniturePlan = PlanByKind.superRefine((plan, ctx) => {
  for (const rule of moduleOf(plan).rules ?? []) if (!rule.holds(plan)) ctx.addIssue({ code: 'custom', message: rule.message, path: rule.path })
})

/** A saved plan as what was built from it, for the ones saved before a module set rules between its fields; the same plan when nothing needs settling. */
export const settlePlan = (plan: FurniturePlan): FurniturePlan => moduleOf(plan).settle?.(plan) ?? plan

/** The module that builds each kind of furniture; null when Knotty has no ficha for it and the expert designs it piece by piece. */
export const MODULE_OF_KIND: Record<DesignKind, FurnitureKind | null> = {
  cabinet: 'cabinet', bookcase: 'cabinet', wardrobe: 'cabinet', wallCabinet: 'cabinet', drawers: 'cabinet', nightstand: 'cabinet', sideboard: 'cabinet', tvStand: 'cabinet', kitchenBase: 'cabinet',
  bed: 'bed',
  shoeRack: 'shoeRack',
  table: 'table', desk: 'table', diningTable: 'table', coffeeTable: 'table', sideTable: 'table', workbench: 'table',
  benchtop: null,
  bench: null,
}

/** Every kind, in the order of MODULES. */
export const FURNITURE_KINDS = Object.keys(MODULES) as FurnitureKind[]

/** The module of a plan: the lookup by its kind always gives the module of that same plan, which the type system cannot follow. */
export const moduleOf = <P extends FurniturePlan>(plan: P) => MODULES[plan.kind] as unknown as FurnitureModule<P, ExpertOf<P['kind']>>

export const buildPlan = (plan: FurniturePlan, catalog: Catalog) => moduleOf(plan).build(plan, catalog)

/** What the plan asked for and `built`, the design its module gave, does not have; null when it came out as asked. */
export const builtAsAsked = (plan: FurniturePlan, built: Design) => moduleOf(plan).builtAsAsked?.(plan, built) ?? null

/** Words joined as in a sentence: "a, b y c". */
const joined = (words: string[], last: 'y' | 'o') => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}` : (words[0] ?? ''))

/** Every kind Knotty builds from a plan, as the person reads it: "una cama, una mesa o un gabinete". */
export const moduleLabels = (last: 'y' | 'o' = 'o') => joined(Object.values(MODULES).map((m) => m.label), last)

/** What changed between two plans, in words for the person and for the expert's context. */
export function describePlanChanges(before: FurniturePlan, after: FurniturePlan): string[] {
  if (before.kind !== after.kind) return [`ahora es ${MODULES[after.kind].label}`]
  return moduleOf(before).describeChanges(before, after)
}

/** Whether two plans represent no effective change for their module; false when kinds differ or the module does not report unchanged plans. */
export function isPlanUnchanged(before: FurniturePlan, after: FurniturePlan): boolean {
  if (before.kind !== after.kind) return false
  return moduleOf(before).isUnchanged?.(before, after) ?? false
}
