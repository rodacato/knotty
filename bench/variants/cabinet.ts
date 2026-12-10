import type { Cell } from '../../src/domain/furniture/reading/reading'
import { LEG_HEIGHT, LEG_HEIGHT_RANGE } from '../../src/domain/furniture/modules/common'
import { DEFAULT_FINGERS } from '../../src/domain/furniture/modules/fingerJoints'
import {
  DEFAULT_CONSTRUCTION,
  type CabinetConstruction,
  type CabinetPlan,
  type PlanCell,
  type PlanColumn,
} from '../../src/domain/furniture/modules/cabinet/schema'

export function benchCabinets(): [string, CabinetPlan][] {
  const cell = (content: Cell['content'], height = 1, shelves: number | null = null, doors: number | null = null): Cell => ({ height, content, shelves, doors })
  const cabinet = (name: string, dimensions: CabinetPlan['dimensions'], columns: CabinetPlan['columns'], extra: Partial<CabinetPlan> = {}): CabinetPlan => ({ kind: 'cabinet', name, dimensions, material: 'T18', base: 'kick', kick: 'low', legHeight: LEG_HEIGHT, legStyle: 'straight', wallMounted: true, construction: DEFAULT_CONSTRUCTION, drawerFingers: DEFAULT_FINGERS, columns, assembly: 'glued', edges: 'banded', ...extra })
  const list: [string, CabinetPlan][] = [
    // The first plan carries every key of the schema; with no fronts, saying its pulls changes nothing.
    ['librero', cabinet('Librero', { width: 550, height: 1800, depth: 300 }, [{ width: 1, cells: [cell('open', 1, 4)] }], { construction: { ...DEFAULT_CONSTRUCTION, pulls: 'none' } })],
    ['buró', cabinet('Buró', { width: 450, height: 550, depth: 400 }, [{ width: 1, cells: [cell('open', 0.6, 0), cell('drawer', 0.4)] }], { base: 'floor', wallMounted: false })],
    ['alacena', cabinet('Alacena', { width: 600, height: 720, depth: 320 }, [{ width: 1, cells: [cell('door', 1, 1, 2)] }], { base: 'floor' })],
    ['cajonera', cabinet('Cajonera', { width: 500, height: 900, depth: 450 }, [{ width: 1, cells: [cell('drawer'), cell('drawer'), cell('drawer')] }])],
    ['mueble de TV', cabinet('Mueble de TV', { width: 1600, height: 500, depth: 400 }, [{ width: 0.32, cells: [cell('door', 1, 0, 1)] }, { width: 0.36, cells: [cell('open', 1, 1)] }, { width: 0.32, cells: [cell('door', 1, 0, 1)] }], { wallMounted: false })],
    // A sideboard on legs, as the reference KC-APA-01: four columns of doors and drawers under open cubbies.
    [
      'aparador con patas',
      cabinet(
        'Aparador',
        { width: 1600, height: 940, depth: 400 },
        [
          { width: 1, cells: [cell('door', 0.75, 1, 1), cell('drawer', 0.25)] },
          { width: 1, cells: [cell('door', 0.75, 1, 1), cell('open', 0.25)] },
          { width: 1, cells: [cell('door', 0.75, 1, 1), cell('open', 0.25)] },
          { width: 1, cells: [cell('drawer', 0.4), cell('drawer', 0.35), cell('open', 0.25)] },
        ],
        { base: 'legs' },
      ),
    ],
    ['buró con patas', cabinet('Buró', { width: 450, height: 550, depth: 400 }, [{ width: 1, cells: [cell('open', 0.6, 0), cell('drawer', 0.4)] }], { base: 'legs', wallMounted: false })],
  ]
  const sideboard = list.find(([name]) => name === 'aparador con patas')![1]
  const drawerChest = list.find(([name]) => name === 'cajonera')![1]
  const legHeights = [LEG_HEIGHT_RANGE.min, LEG_HEIGHT_RANGE.max].map((legHeight): [string, CabinetPlan] => [`aparador con patas de ${legHeight} mm`, { ...sideboard, legHeight }])
  const nightstandOnLegs = list.find(([name]) => name === 'buró con patas')![1]
  const splayedLegs: [string, CabinetPlan][] = [['aparador con patas abiertas', { ...sideboard, legStyle: 'splayed' }], ['buró con patas abiertas', { ...nightstandOnLegs, legStyle: 'splayed' }], [`aparador con patas abiertas de ${LEG_HEIGHT_RANGE.max} mm`, { ...sideboard, legHeight: LEG_HEIGHT_RANGE.max, legStyle: 'splayed' }]]
  const tapered: [string, CabinetPlan][] = [['aparador con patas cónicas', { ...sideboard, legStyle: 'tapered' }], ['buró con patas cónicas', { ...nightstandOnLegs, legStyle: 'tapered' }], [`aparador con patas cónicas de ${LEG_HEIGHT_RANGE.min} mm`, { ...sideboard, legStyle: 'tapered', legHeight: LEG_HEIGHT_RANGE.min }]]
  const withPulls = (['notch', 'handle'] as const).map((pulls): [string, CabinetPlan] => [`aparador con ${pulls === 'notch' ? 'muesca' : 'jaladeras'}`, { ...sideboard, construction: { ...sideboard.construction, pulls } }])
  const withFingers = [3, 5, 9].map((drawerFingers): [string, CabinetPlan] => [`cajonera con ${drawerFingers} dedos`, { ...drawerChest, construction: { ...drawerChest.construction, drawerCorners: 'fingers' }, drawerFingers }])
  // Columns that stop short of the floor: one between two that reach it, with the back and the kick in stretches; one at an end, raised over a leg frame whose legs go up to it.
  const empty: PlanCell = { height: 0.4, content: 'void', shelves: null, doors: null }
  const withVoids: [string, CabinetPlan][] = [
    ['aparador con una columna colgada', cabinet('Aparador', { width: 1200, height: 800, depth: 400 }, [{ width: 1, cells: [cell('door', 1, 1, 1)] }, { width: 1, cells: [empty, cell('open', 0.6, 0)] }, { width: 1, cells: [cell('open', 1, 1)] }], { wallMounted: false, construction: { ...DEFAULT_CONSTRUCTION, top: 'over' } })],
    ['librero con una columna levantada', cabinet('Librero', { width: 880, height: 760, depth: 350 }, [{ width: 0.39, cells: [cell('open', 0.62, 0), cell('open', 0.38, 0)] }, { width: 0.61, cells: [{ ...empty, height: 0.37 }, cell('open', 0.63, 0)] }], { base: 'legs', wallMounted: false })],
  ]
  // Split cells: a bookcase whose levels each have their own divider, and a chest whose rows split their drawers each their own way.
  const split = (height: number, columns: PlanColumn[]): PlanCell => ({ height, content: 'open', shelves: null, doors: null, columns })
  const row = (...widths: [number, PlanCell][]): PlanColumn[] => widths.map(([width, c]) => ({ width, cells: [c] }))
  const withSplitCells: [string, CabinetPlan][] = [
    ['librero con divisores por nivel', cabinet('Librero', { width: 900, height: 1500, depth: 300 }, [{ width: 1, cells: [split(0.25, row([0.34, cell('open', 1, 0)], [0.66, cell('open', 1, 0)])), split(0.25, row([0.5, cell('open', 1, 0)], [0.5, cell('open', 1, 0)])), split(0.25, row([0.42, cell('open', 1, 1)], [0.58, cell('open', 1, 0)])), split(0.25, row([0.66, cell('open', 1, 0)], [0.34, cell('open', 1, 0)]))] }], { base: 'floor' })],
    ['cajonera con cajones que cruzan', cabinet('Cajonera', { width: 1150, height: 780, depth: 550 }, [{ width: 1, cells: [split(0.375, row([2, cell('drawer')], [1, cell('drawer')])), split(0.375, row([1, cell('drawer')], [2, cell('drawer')])), split(0.25, row([2, cell('drawer')], [1, cell('open', 1, 1)]))] }], { base: 'legs', wallMounted: true })],
  ]
  // A back by cell: a bookcase open to the wall in the middle, with a back behind its lowest and highest niches that squares it as two deep rails would.
  const niche = (back: boolean): PlanCell => ({ ...cell('open', 0.2, 0), ...(back ? {} : { back: false }) })
  const withCellBacks: [string, CabinetPlan][] = [['librero abierto al muro en medio', cabinet('Librero', { width: 600, height: 1800, depth: 300 }, [{ width: 1, cells: [niche(true), niche(false), niche(false), niche(false), niche(true)] }], { construction: { ...DEFAULT_CONSTRUCTION, shelves: 'fixed' } })]]
  const withTopFingers = ['librero', 'aparador con patas'].map((name): [string, CabinetPlan] => {
    const plan = list.find(([n]) => n === name)![1]
    return [`${name} con cubierta de dedos`, { ...plan, construction: { ...plan.construction, top: 'fingers' } }]
  })
  // Drawer fronts that close against the front edges of the box, and a drawer too low for two screws at each corner.
  const withDrawerEdges: [string, CabinetPlan][] = [
    ['cajonera con frentes sobrepuestos', { ...drawerChest, construction: { ...drawerChest.construction, drawerFronts: 'overlay' } }],
    ['buró con cajón bajito', cabinet('Buró', { width: 500, height: 450, depth: 400 }, [{ width: 1, cells: [cell('open', 0.75, 0), cell('drawer', 0.25)] }], { base: 'floor', wallMounted: false })],
  ]
  // Knocked down: the three that go through a door whole stay glued, and a bookcase too long to turn on a stair takes minifix at its corners.
  const bookcase = list.find(([name]) => name === 'librero')![1]
  const knockedDown: [string, CabinetPlan][] = [
    ['librero desarmable con minifix', { ...bookcase, assembly: 'cams' }],
    ['cajonera desarmable con minifix', { ...drawerChest, assembly: 'cams' }],
    ['aparador con patas desarmable con pernos', { ...sideboard, assembly: 'bolts' }],
    ['librero de 2250 mm, desarmable con minifix', { ...bookcase, dimensions: { width: 550, height: 2250, depth: 300 }, assembly: 'cams' }],
  ]
  const inSight: [string, CabinetPlan][] = [['aparador con patas, cantos a la vista', { ...sideboard, edges: 'exposed' }]]
  // Sliding doors: two leaves over one opening, and one leaf in front of a split cell, with a divider and a shelf behind its track.
  const slidingBuild: CabinetConstruction = { ...DEFAULT_CONSTRUCTION, doors: 'sliding', top: 'over', pulls: 'notch' }
  const withSlidingDoors: [string, CabinetPlan][] = [
    ['aparador con dos corredizas', cabinet('Aparador', { width: 900, height: 650, depth: 400 }, [{ width: 1, cells: [cell('door', 1, 0, 2)] }], { base: 'legs', wallMounted: false, construction: slidingBuild })],
    ['rack con una corrediza y un divisor detrás', cabinet('Rack', { width: 800, height: 600, depth: 400 }, [{ width: 1, cells: [{ ...split(1, row([1, cell('open', 1, 0)], [1, cell('open', 1, 1)])), content: 'door', doors: 1 }] }], { base: 'legs', wallMounted: false, construction: slidingBuild })],
  ]
  // Chests opened from above: under open niches, with the floor at mid-height or down to the bottom behind an inset front, and a trunk whose top is the lid.
  const chest = (shelves: number): PlanCell => ({ height: 0.5, content: 'chest', shelves, doors: null })
  const mixedDoors: [string, CabinetPlan][] = [
    ['aparador con una corrediza entre abatibles', cabinet('Aparador', { width: 1200, height: 800, depth: 400 }, [{ width: 1, cells: [cell('door', 1, 1, 1)] }, { width: 1, cells: [{ ...cell('door', 1, 1, 1), own: { doors: 'sliding' } }] }, { width: 1, cells: [cell('door', 1, 1, 1)] }])],
    ['aparador de corredizas con una puerta embutida', cabinet('Aparador', { width: 900, height: 800, depth: 400 }, [{ width: 2, cells: [cell('door', 1, 0, 2)] }, { width: 1, cells: [{ ...cell('door', 1, 1, 1), own: { doors: 'inset', hinges: 'right' } }] }], { construction: slidingBuild })],
  ]
  const kitchenBases: [string, CabinetPlan][] = [
    ['gabinete de cocina con zoclo de cocina', cabinet('Gabinete de cocina', { width: 600, height: 870, depth: 580 }, [{ width: 1, cells: [cell('door', 0.8, 1, 2), cell('drawer', 0.2)] }], { kick: 'kitchen', construction: { ...DEFAULT_CONSTRUCTION, drawerFronts: 'overlay' } })],
    ['isla con zoclo de cocina y puertas embutidas', cabinet('Isla', { width: 1200, height: 900, depth: 600 }, [{ width: 1, cells: [cell('door', 1, 1, 2)] }, { width: 1, cells: [cell('door', 1, 1, 2)] }], { kick: 'kitchen', wallMounted: false, construction: { ...DEFAULT_CONSTRUCTION, doors: 'inset', top: 'over' } })],
  ]
  const withChests: [string, CabinetPlan][] = [
    ['librero de cabecera con baúles', cabinet('Librero de cabecera', { width: 1900, height: 1000, depth: 300 }, [1, 1, 1].map((width) => ({ width, cells: [chest(1), cell('open', 0.5, 0)] })), { base: 'floor', construction: { ...DEFAULT_CONSTRUCTION, top: 'over', shelves: 'fixed', pulls: 'notch' } })],
    ['gabinete con baúl embutido', cabinet('Gabinete', { width: 600, height: 900, depth: 400 }, [{ width: 1, cells: [chest(0), cell('open', 0.5, 0)] }], { base: 'kick', construction: { ...DEFAULT_CONSTRUCTION, doors: 'inset' } })],
    ['baúl con la cubierta de tapa', cabinet('Baúl', { width: 1200, height: 480, depth: 420 }, [{ width: 1, cells: [{ ...chest(0), height: 1 }] }], { base: 'floor', wallMounted: false, construction: { ...DEFAULT_CONSTRUCTION, top: 'over', pulls: 'notch' } })],
  ]
  // Rods to hang clothes from: behind doors beside shelves and drawers, and two in the open, one over the other.
  const hang = (content: 'open' | 'door', height: number): PlanCell => ({ height, content, shelves: 0, doors: content === 'door' ? 1 : null, rod: true })
  const withRods: [string, CabinetPlan][] = [
    [
      'clóset con tubo y cajones',
      cabinet('Clóset', { width: 1000, height: 2010, depth: 580 }, [
        { width: 0.56, cells: [hang('door', 0.82), cell('open', 0.18, 0)] },
        { width: 0.44, cells: [cell('drawer', 0.11), cell('drawer', 0.11), cell('door', 0.6, 3, 1), cell('open', 0.18, 0)] },
      ]),
    ],
    ['perchero de doble tubo', cabinet('Perchero', { width: 900, height: 2100, depth: 560 }, [{ width: 1, cells: [hang('open', 0.5), hang('open', 0.5)] }], { base: 'floor' })],
  ]
  // Cable passes: behind an open cell and behind doors of a TV unit with a nailed back, and one asked where the cell has no back.
  const wired = (content: 'open' | 'door', height: number, extra: Partial<PlanCell> = {}): PlanCell => ({ ...cell(content, height, 0, content === 'door' ? 1 : undefined), cable: true, ...extra })
  const withCables: [string, CabinetPlan][] = [
    ['mueble de TV con pasacables', cabinet('Mueble de TV', { width: 1500, height: 500, depth: 400 }, [{ width: 1, cells: [wired('door', 1)] }, { width: 1, cells: [wired('open', 0.5), cell('open', 0.5, 0)] }, { width: 1, cells: [cell('door', 1, 1, 1)] }])],
    ['mueble de TV con pasacables donde no hay trasera', cabinet('Mueble de TV', { width: 1200, height: 500, depth: 400 }, [{ width: 1, cells: [wired('open', 1, { back: false })] }, { width: 1, cells: [wired('door', 1)] }])],
  ]
  return [...list, ...withCables, ...withPulls, ...legHeights, ...tapered, ...splayedLegs, ...withFingers, ...withTopFingers, ...withVoids, ...withSplitCells, ...withDrawerEdges, ...withCellBacks, ...knockedDown, ...inSight, ...withSlidingDoors, ...mixedDoors, ...kitchenBases, ...withChests, ...withRods]
}
