import type { ShoeRackPlan } from '../../src/domain/furniture/modules/shoeRack'

export function benchShoeRacks(): [string, ShoeRackPlan][] {
  const rack = (name: string, dimensions: ShoeRackPlan['dimensions'], extra: Partial<ShoeRackPlan> = {}): ShoeRackPlan => ({ kind: 'shoeRack', name, dimensions, material: 'T18', levels: 4, bootLevel: false, front: 'open', pulls: 'none', base: 'kick', seat: false, wallMounted: false, edges: 'banded', ...extra })
  return [
    ['abierta', rack('Zapatera', { width: 800, height: 900, depth: 330 })],
    ['con puertas', rack('Zapatera con puertas', { width: 800, height: 900, depth: 330 }, { front: 'doors', wallMounted: true })],
    ['con puertas, cantos a la vista', rack('Zapatera con puertas', { width: 800, height: 900, depth: 330 }, { front: 'doors', wallMounted: true, edges: 'exposed' })],
    ['angosta con una puerta', rack('Zapatera', { width: 500, height: 900, depth: 300 }, { front: 'doors', base: 'floor', wallMounted: true })],
    ['con puertas de muesca', rack('Zapatera con puertas', { width: 800, height: 900, depth: 330 }, { front: 'doors', pulls: 'notch', wallMounted: true })],
    ['con puertas de jaladera', rack('Zapatera con puertas', { width: 500, height: 900, depth: 300 }, { front: 'doors', pulls: 'handle', wallMounted: true })],
    ['alta con nivel para botas', rack('Zapatera alta', { width: 800, height: 1500, depth: 380 }, { levels: 6, bootLevel: true, front: 'doors', wallMounted: true })],
    ['banca zapatera', rack('Banca zapatera', { width: 900, height: 450, depth: 330 }, { levels: 2, seat: true })],
  ]
}
