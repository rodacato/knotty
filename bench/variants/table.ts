import type { TablePlan } from '../../src/domain/furniture/modules/table'

export function benchTables(): [string, TablePlan][] {
  const table = (use: TablePlan['use'], name: string, dimensions: TablePlan['dimensions'], extra: Partial<TablePlan> = {}): TablePlan => ({ kind: 'table', use, name, material: 'T18', dimensions, overhang: 0, shelf: false, pedestal: { side: 'none', drawers: 0, pulls: 'none' }, legs: 'panel', legStyle: 'straight', stretcher: 'none', corners: 'square', cable: false, assembly: 'glued', edges: 'banded', ...extra })
  const variants: [string, TablePlan][] = [
    ['comedor', table('dining', 'Mesa de comedor', { width: 1500, height: 750, depth: 900 }, { overhang: 50 })],
    ['comedor largo', table('dining', 'Mesa de comedor', { width: 1800, height: 750, depth: 900 }, { overhang: 50 })],
    ['centro', table('coffee', 'Mesa de centro', { width: 1000, height: 420, depth: 550 }, { shelf: true })],
    ['lateral', table('side', 'Mesa lateral', { width: 500, height: 550, depth: 400 }, { shelf: true })],
    ['escritorio', table('desk', 'Escritorio', { width: 1200, height: 750, depth: 600 })],
    ['mesa de trabajo', table('standing', 'Mesa de trabajo', { width: 1500, height: 900, depth: 700 }, { overhang: 30, shelf: true })],
    ['escritorio de pie', table('standing', 'Escritorio de pie', { width: 1200, height: 1050, depth: 700 }, { overhang: 30 })],
    ['banco', table('seat', 'Banca', { width: 1200, height: 450, depth: 350 }, { shelf: true })],
    ['banco para uno', table('seat', 'Banco', { width: 400, height: 450, depth: 350 }, { overhang: 30 })],
    ...([1, 2, 3, 4] as const).flatMap((drawers) =>
      (['left', 'right'] as const).map((side): [string, TablePlan] => [`escritorio con ${drawers} cajones a la ${side === 'left' ? 'izquierda' : 'derecha'}`, table('desk', 'Escritorio con cajonera', { width: 1300, height: 750, depth: 600 }, { pedestal: { side, drawers } })]),
    ),
  ]
  const onLegs = variants.map(([name, plan]): [string, TablePlan] => [`${name} con patas`, { ...plan, legs: 'legs' }])
  const tapered = onLegs.filter(([name]) => /^(comedor|comedor largo|centro|escritorio con 2 cajones a la izquierda) con patas$/.test(name)).map(([name, plan]): [string, TablePlan] => [`${name} cónicas`, { ...plan, legStyle: 'tapered' }])
  // Splayed: a top that overhangs all round, the same on a long table with legs in between, a desk whose back legs stay at the wall, and a flush top, where none can lean.
  const splayedLegs = onLegs.filter(([name]) => /^(comedor|comedor largo|centro|escritorio) con patas$/.test(name)).map(([name, plan]): [string, TablePlan] => [`${name} abiertas`, { ...plan, overhang: Math.max(plan.overhang, 40), legStyle: 'splayed' }])
  const flushSplayed: [string, TablePlan] = ['comedor al ras con patas abiertas', { ...onLegs.find(([name]) => name === 'comedor con patas')![1], overhang: 0, legStyle: 'splayed' }]
  const all = [...variants, ...onLegs, ...tapered, ...splayedLegs, flushSplayed]
  // Knocked down: bolts where the aprons meet the legs or the panel ends, and minifix in a desk with its pedestal.
  const knockedDown = (['comedor largo', 'comedor largo con patas', 'mesa de trabajo con patas'] as const).map((name): [string, TablePlan] => [`${name}, desarmable con pernos`, { ...all.find(([n]) => n === name)![1], assembly: 'bolts' }])
  const desk = all.find(([n]) => n === 'escritorio con 3 cajones a la izquierda')![1]
  // Rounded corners: all four where the top overhangs all round, and only the front two on a desk, whose ends reach the back edge.
  const rounded = (['comedor con patas', 'mesa de trabajo'] as const).map((name): [string, TablePlan] => [`${name}, de esquinas redondeadas`, { ...all.find(([n]) => n === name)![1], corners: 'rounded' }])
  // Cable passes: in the middle of a plain desk, moved off a cleat or a pedestal, and through a top that also has rounded corners.
  const wired = all.filter(([n]) => /^(escritorio|escritorio con 3 cajones a la izquierda|escritorio con patas)$/.test(n)).map(([name, plan]): [string, TablePlan] => [`${name}, con pasacables`, { ...plan, cable: true }])
  const wiredRounded: [string, TablePlan] = ['escritorio de esquinas redondeadas con pasacables', { ...all.find(([n]) => n === 'escritorio')![1], overhang: 30, corners: 'rounded', cable: true }]
  const roundedDesk: [string, TablePlan] = ['escritorio de esquinas redondeadas', { ...all.find(([n]) => n === 'escritorio')![1], overhang: 30, corners: 'rounded' }]
  // Low stretchers: an H under a long table, between its middle legs, with every leg style and knocked down; one at the leg end of a desk; an H under a stool.
  const of = (name: string) => all.find(([n]) => n === name)![1]
  const tiedLow: [string, TablePlan][] = [
    ...(['comedor con patas', 'comedor con patas cónicas', 'comedor con patas abiertas'] as const).map((name): [string, TablePlan] => [`${name}, con travesaños en H`, { ...of(name), stretcher: 'h' }]),
    ['comedor largo con patas, con travesaños en H, desarmable con pernos', { ...of('comedor largo con patas'), stretcher: 'h', assembly: 'bolts' }],
    ['escritorio con 2 cajones a la izquierda con patas cónicas, con travesaño', { ...of('escritorio con 2 cajones a la izquierda con patas cónicas'), stretcher: 'ends' }],
    ['escritorio con patas abiertas, con travesaños', { ...of('escritorio con patas abiertas'), stretcher: 'ends' }],
    ['banco para uno con patas, con travesaños en H', { ...of('banco para uno con patas'), stretcher: 'h' }],
  ]
  const pulled = (['notch', 'handle'] as const).map((pulls): [string, TablePlan] => [`escritorio con 3 cajones a la izquierda, con ${pulls === 'notch' ? 'muesca' : 'jaladeras'}`, { ...desk, pedestal: { ...desk.pedestal, pulls } }])
  return [...all, ...tiedLow, ...pulled, ...knockedDown, ...rounded, roundedDesk, ...wired, wiredRounded, ['escritorio con 3 cajones a la izquierda, desarmable con minifix', { ...desk, assembly: 'cams' }], ['escritorio con 3 cajones a la izquierda, cantos a la vista', { ...desk, edges: 'exposed' }]]
}
