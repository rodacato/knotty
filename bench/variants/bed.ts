import { MattressSize } from '../../src/domain/design/kind'
import { BED_LABELS, BedPlan } from '../../src/domain/furniture/modules/bed'
import { LEG_HEIGHT, LEG_HEIGHT_RANGE, MIN_CARCASS_HEIGHT, TALLEST_BASE } from '../../src/domain/furniture/modules/common'
import { DEFAULT_FINGERS } from '../../src/domain/furniture/modules/fingerJoints'

/** What an absent choice of the drawers means, said out loud: the bench's plans carry every key of the schema. */
const PLAIN_DRAWERS = { mount: 'inset', style: 'flat', pulls: 'notch', corners: 'screwed', fingers: DEFAULT_FINGERS } as const

export function benchBeds(): [string, BedPlan][] {
  const variants: [string, BedPlan][] = []
  for (const mattress of MattressSize.options)
    for (const style of BedPlan.shape.headboard.shape.style.options)
      for (const side of BedPlan.shape.drawers.shape.side.options)
        for (const position of BedPlan.shape.drawers.shape.position.options) {
          if (side === 'none' && position !== 'head') continue
          if (style === 'daybed' && side === 'both') continue
          const drawers = side === 'none' ? BED_LABELS.drawerSide.none.phrase : `${BED_LABELS.drawerSide[side].phrase} ${BED_LABELS.drawerPosition[position].phrase}`
          variants.push([
            `${mattress}, ${BED_LABELS.headboard[style].phrase}, ${drawers}`,
            { kind: 'bed', name: 'Cama', mattress, material: 'T18', height: 400, legs: 'none', legHeight: LEG_HEIGHT, legStyle: 'straight', drawers: { side, count: side === 'none' ? 0 : 3, position, ...PLAIN_DRAWERS }, headboard: { style, height: 1100, depth: 250, shelves: 2, cap: false, arms: 'square' }, platform: 'panel', lip: false, assembly: 'glued', edges: 'banded' },
          ])
        }
  const base: BedPlan = { kind: 'bed', name: 'Cama', mattress: 'matrimonial', material: 'T18', height: 400, legs: 'legs', legHeight: LEG_HEIGHT, drawers: { side: 'none', count: 0, position: 'head' }, headboard: { style: 'plain', height: 1100, depth: 250, shelves: 2 } }
  for (const mattress of MattressSize.options)
    // Up to the tallest legs that leave the frame its height under a base still comfortable to sit on: taller ones get bed.height.
    for (const legHeight of [LEG_HEIGHT_RANGE.min, LEG_HEIGHT, TALLEST_BASE - MIN_CARCASS_HEIGHT])
      variants.push([`${mattress}, cabecera lisa, patas de ${legHeight} mm`, { ...base, mattress, legHeight, height: legHeight + MIN_CARCASS_HEIGHT }])
  for (const style of BedPlan.shape.headboard.shape.style.options.filter((s) => s !== 'plain' && s !== 'daybed'))
    variants.push([`matrimonial, ${BED_LABELS.headboard[style].phrase}, patas de ${LEG_HEIGHT} mm`, { ...base, headboard: { ...base.headboard, style } }])
  // The trim: a lip on every open edge and a cap on every headboard, with drawers on one side, and the lip on a bed with no headboard, raised on legs.
  const drawn: BedPlan = { ...base, legs: 'none', drawers: { side: 'left', count: 3, position: 'center' } }
  for (const style of BedPlan.shape.headboard.shape.style.options)
    variants.push([`matrimonial, ${BED_LABELS.headboard[style].phrase}, con tope del colchón${style === 'none' ? '' : ' y copete'}`, { ...drawn, lip: true, headboard: { ...drawn.headboard, style, cap: true } }])
  variants.push(['matrimonial, sin cabecera, patas, con tope del colchón', { ...base, lip: true, headboard: { ...base.headboard, style: 'none' } }])
  // Overlay fronts wherever the drawers gather, with a closed stretch on either end or none; and the other choices of the fronts and the boxes.
  for (const position of BedPlan.shape.drawers.shape.position.options)
    for (const count of [2, 4]) variants.push([`queen, cabecera lisa, ${count} cajones sobrepuestos por lado ${BED_LABELS.drawerPosition[position].phrase}`, { ...drawn, mattress: 'queen', drawers: { side: 'both', count, position, mount: 'overlay' } }])
  variants.push(['matrimonial, cabecera lisa, cajones ranurados con muesca', { ...drawn, drawers: { ...drawn.drawers, style: 'grooved', pulls: 'notch' } }])
  for (const fingers of [3, 5, 9]) variants.push([`matrimonial, cabecera lisa, cajones con ${fingers} dedos por esquina`, { ...drawn, drawers: { ...drawn.drawers, corners: 'fingers', fingers } }])
  variants.push([`matrimonial, cabecera lisa, patas cónicas de ${LEG_HEIGHT} mm`, { ...base, legStyle: 'tapered' }])
  variants.push(['individual, sin cabecera, patas cónicas de 250 mm', { ...base, mattress: 'individual', legHeight: 250, height: 450, legStyle: 'tapered', headboard: { style: 'none', height: 1100, depth: 0, shelves: 0 } }])
  variants.push(['individual, cama de día con los brazos en diagonal', { ...drawn, mattress: 'individual', lip: true, drawers: { side: 'left', count: 3, position: 'center' }, headboard: { style: 'daybed', height: 800, depth: 0, shelves: 0, cap: true, arms: 'sloped' } }])
  variants.push(['individual, cama de día sin copete, con los brazos en diagonal y cajones a la derecha', { ...drawn, mattress: 'individual', drawers: { side: 'right', count: 2, position: 'center' }, headboard: { style: 'daybed', height: 750, depth: 0, shelves: 0, arms: 'sloped' } }])
  variants.push([
    'individual, cama de día con copete, tope y cajones sobrepuestos con jaladeras',
    { ...drawn, mattress: 'individual', lip: true, drawers: { side: 'left', count: 3, position: 'center', mount: 'overlay', pulls: 'handle' }, headboard: { style: 'daybed', height: 830, depth: 0, shelves: 0, cap: true } },
  ])
  // Knocked down: bolts in the daybed and in a bed on legs, minifix in a queen with drawers on both sides.
  const named = (name: string) => variants.find(([n]) => n === name)![1]
  variants.push(['individual, cama de día con copete y tope, desarmable con pernos', { ...named('individual, cama de día con copete, tope y cajones sobrepuestos con jaladeras'), assembly: 'bolts' }])
  variants.push([`matrimonial, cabecera lisa, patas de ${LEG_HEIGHT} mm, desarmable con pernos`, { ...named(`matrimonial, cabecera lisa, patas de ${LEG_HEIGHT} mm`), assembly: 'bolts' }])
  variants.push(['queen, cabecera librero, cajones de los dos lados, desarmable con minifix', { ...named('queen, cabecera librero, cajones de los dos lados hacia la cabecera'), assembly: 'cams' }])
  variants.push(['queen, cabecera librero, cajones de los dos lados, cantos a la vista', { ...named('queen, cabecera librero, cajones de los dos lados hacia la cabecera'), edges: 'exposed' }])
  // Slats under the mattress: over closed sides, on legs, over drawers (inset and overlay) and inside a daybed; from the queen up they take a rail halfway across.
  for (const mattress of MattressSize.options) {
    variants.push([`${mattress}, cabecera lisa, sin cajones, de tablillas`, { ...drawn, mattress, drawers: base.drawers, platform: 'slats' }])
    variants.push([`${mattress}, sin cabecera, patas, de tablillas`, { ...base, mattress, platform: 'slats', headboard: { ...base.headboard, style: 'none' } }])
    variants.push([`${mattress}, cabecera librero, cajones de los dos lados, de tablillas`, { ...drawn, mattress, platform: 'slats', drawers: { side: 'both', count: 3, position: 'center' }, headboard: { ...drawn.headboard, style: 'bookcase' } }])
  }
  variants.push(['queen, cabecera lisa, 2 cajones sobrepuestos a la izquierda hacia la cabecera, de tablillas', { ...drawn, mattress: 'queen', platform: 'slats', drawers: { side: 'left', count: 2, position: 'head', mount: 'overlay' } }])
  variants.push(['individual, cama de día de tablillas, con tope y copete', { ...drawn, mattress: 'individual', platform: 'slats', lip: true, headboard: { style: 'daybed', height: 800, depth: 0, shelves: 0, cap: true } }])
  return variants
}
