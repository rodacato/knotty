import { MATTRESSES } from '../../../design/kind'
import { LONGEST_WHOLE, assemblyFields } from '../assembly'
import { BACKREST_RISE, CAP_OVERHANG, LEG_HEIGHT_RANGE, MATTRESS_LIP, MATTRESS_THICKNESS, PLAN_MEASURE, SLAT } from '../common'
import { edgeBandingField } from '../edgeBanding'
import { choice, fromLabels, material, note, number, numbers, section, stepper, yesNo, type FieldSpec } from '../fields'
import { FINGERS_RANGE } from '../fingerJoints'
import { legStyleField } from '../legs'
import { BED_LABELS, HEADBOARD_DEPTH, MATTRESS_PLAY, MATTRESS_SIZES, MAX_DRAWERS_PER_SIDE, drawerBuild, hasDrawers, headboardFits, headboardRises, headboardRoom, isDaybed, type BedPlan } from './schema'

/** A base too wide to turn on a stair whichever way it is carried: its length always is. */
const wideBase = (plan: BedPlan) => MATTRESSES[plan.mattress][0] + MATTRESS_PLAY > LONGEST_WHOLE
/** A daybed whose backrest rises too little over the mattress to lean on. */
const lowBackrest = (plan: BedPlan) => isDaybed(plan) && plan.headboard.height - plan.height - MATTRESS_THICKNESS < BACKREST_RISE
const deepHeadboard = (plan: BedPlan) => plan.headboard.style === 'bookcase' || plan.headboard.style === 'storage'
const withDrawers = (plan: BedPlan, drawers: Partial<BedPlan['drawers']>): BedPlan => ({ ...plan, drawers: { ...plan.drawers, ...drawers } })
/** A daybed stands on its arms and backrest, with drawers on one side only: choosing it settles both. */
const asDaybed = (plan: BedPlan): BedPlan => ({ ...plan, legs: 'none', drawers: plan.drawers.side === 'both' ? { ...plan.drawers, side: 'left' } : plan.drawers })
const withHeadboard = (plan: BedPlan, headboard: Partial<BedPlan['headboard']>): BedPlan => ({ ...plan, headboard: { ...plan.headboard, ...headboard } })
/** The reference gives no height for a headboard: over the base, the mattress and what a back needs to lean on (valores-de-referencia.md §11, BACKREST_RISE), and never less than what it carries. */
const usualHeadboard = (plan: BedPlan) => plan.height + Math.max(MATTRESS_THICKNESS + BACKREST_RISE, headboardRoom(plan))
/** A bed without a headboard stores a height that means nothing: the chosen type keeps a height only if it holds its rules. */
function withHeadboardStyle(plan: BedPlan, style: BedPlan['headboard']['style']): BedPlan {
  const chosen = withHeadboard(plan, { style })
  const standing = headboardFits(chosen) && headboardRises(chosen) ? chosen : withHeadboard(chosen, { height: usualHeadboard(chosen) })
  return style === 'daybed' ? asDaybed(standing) : standing
}

/** A bed's plan: the mattress sets its size; the base, its drawers and the headboard are choices. */
export const bedFields: FieldSpec<BedPlan>[] = [
  section('Colchón y base', [
    choice({ key: 'mattress', label: 'Colchón', lockedByDefault: true, ...fromLabels(BED_LABELS.mattress), get: (p) => p.mattress, set: (p, mattress) => ({ ...p, mattress }) }),
    note('El largo y el ancho de la cama salen del colchón, con 2 cm de holgura para meterlo y sacarlo.', undefined, 'mattress'),
    note(`Son las medidas de México (${MATTRESS_SIZES} cm). Mide tu colchón antes de cortar: los importados suelen medir 203 de largo, y el king de Estados Unidos es más angosto.`, undefined, 'mattress'),
    numbers(2, [number({ key: 'height', label: 'Alto de la base', ...PLAN_MEASURE, get: (p) => p.height, set: (p, height) => ({ ...p, height }) })]),
    material({ key: 'material', label: 'Triplay', use: 'carcass', get: (p) => p.material, set: (p, material) => ({ ...p, material }) }),
    edgeBandingField<BedPlan>(),
    note('Con cajones la cama no lleva patas: el zoclo sostiene el banco de cajones.', hasDrawers, 'legs'),
    note('De la matrimonial en adelante lleva una fila de patas al centro, bajo la espina, que cargan como las de los lados: en un piso desnivelado, calza la que no asiente.', (p) => p.legs === 'legs' && p.mattress !== 'individual' && !hasDrawers(p) && !isDaybed(p), 'legs'),
    choice({ key: 'legs', label: 'Patas', part: 'Patas', ...fromLabels(BED_LABELS.legs), visibleWhen: (p) => !hasDrawers(p) && !isDaybed(p), get: (p) => p.legs, set: (p, legs) => ({ ...p, legs }) }),
    numbers(2, [number({ key: 'legHeight', label: 'Alto de las patas', part: 'Patas', min: LEG_HEIGHT_RANGE.min, max: LEG_HEIGHT_RANGE.max, get: (p) => p.legHeight, set: (p, legHeight) => ({ ...p, legHeight }) })], (p) => p.legs === 'legs' && !hasDrawers(p)),
    legStyleField((p) => p.legs === 'legs'),
    choice({ key: 'platform', label: 'Bajo el colchón', ...fromLabels(BED_LABELS.platform), get: (p) => p.platform ?? 'panel', set: (p, platform) => ({ ...p, platform }) }),
    note(`Tablillas de ${SLAT.width / 10} cm a lo ancho, con ${SLAT.gap / 10} cm o menos entre una y otra, embutidas entre los costados sobre un listón y atornilladas: el colchón respira y la base pesa menos. Con cajones, entre ellas cae polvo.`, (p) => p.platform === 'slats', 'platform'),
    yesNo({ key: 'lip', label: 'Tope del colchón', get: (p) => !!p.lip, set: (p, lip) => ({ ...p, lip }) }),
    note(`Un listón de ${MATTRESS_LIP / 10} cm sobre la plataforma en cada orilla que la cabecera, los brazos o el respaldo dejan abierta, para que el colchón no se salga. La cama crece lo que mide el triplay por cada uno, y la holgura queda igual.`, (p) => !!p.lip && p.platform !== 'slats', 'lip'),
    note(`Con tablillas, las tablas de la base suben ${MATTRESS_LIP / 10} cm más en cada orilla abierta y detienen el colchón. La cama crece lo que mide el triplay por cada una.`, (p) => !!p.lip && p.platform === 'slats', 'lip'),
  ]),
  section('Cajones', [
    note('Los lados se ven desde el pie de la cama.', undefined, 'drawers.side'),
    note('Junto a la cabecera suele ir el buró, y tapa el cajón que quede detrás: si llevas buró, junta los cajones hacia el pie.', (p) => hasDrawers(p) && !isDaybed(p) && p.drawers.position !== 'foot', 'drawers.position'),
    choice({
      key: 'drawers.side',
      label: 'Lado',
      ariaLabel: 'Lado de los cajones',
      ...fromLabels(BED_LABELS.drawerSide),
      get: (p) => p.drawers.side,
      // Choosing a side puts at least one drawer on it; both sides leave no side for a daybed's backrest, so the headboard goes plain.
      set: (p, side) => {
        const placed: BedPlan = { ...withDrawers(p, { side, count: side === 'none' ? p.drawers.count : Math.max(1, p.drawers.count) }), legs: side === 'none' ? p.legs : 'none' }
        return side === 'both' && isDaybed(p) ? withHeadboard(placed, { style: 'plain' }) : placed
      },
    }),
    stepper({ key: 'drawers.count', label: 'Por lado', ariaLabel: 'cajones por lado', min: 1, max: MAX_DRAWERS_PER_SIDE, visibleWhen: (p) => p.drawers.side !== 'none', get: (p) => p.drawers.count, set: (p, count) => withDrawers(p, { count }) }),
    choice({ key: 'drawers.position', label: 'Se juntan hacia', ariaLabel: 'Hacia dónde se juntan', ...fromLabels(BED_LABELS.drawerPosition), visibleWhen: (p) => p.drawers.side !== 'none', get: (p) => p.drawers.position, set: (p, position) => withDrawers(p, { position }) }),
    choice({ key: 'drawers.mount', label: 'Frentes', ariaLabel: 'Cómo van los frentes', ...fromLabels(BED_LABELS.drawerMount), visibleWhen: hasDrawers, get: (p) => drawerBuild(p).mount, set: (p, mount) => withDrawers(p, { mount }) }),
    note('Sobrepuestos tapan los divisores de canto a canto, y el zoclo queda metido el grueso del triplay.', (p) => hasDrawers(p) && drawerBuild(p).mount === 'overlay', 'drawers.mount'),
    choice({ key: 'drawers.style', label: 'Acabado de los frentes', ...fromLabels(BED_LABELS.drawerStyle), visibleWhen: hasDrawers, get: (p) => drawerBuild(p).style, set: (p, style) => withDrawers(p, { style }) }),
    choice({ key: 'drawers.pulls', label: 'Jaladeras', ...fromLabels(BED_LABELS.pulls), visibleWhen: hasDrawers, get: (p) => drawerBuild(p).pulls, set: (p, pulls) => withDrawers(p, { pulls }) }),
    choice({ key: 'drawers.corners', label: 'Esquinas del cajón', ...fromLabels(BED_LABELS.drawerCorners), visibleWhen: hasDrawers, get: (p) => drawerBuild(p).corners, set: (p, corners) => withDrawers(p, { corners }) }),
    stepper({ key: 'drawers.fingers', label: 'Dedos por esquina', ariaLabel: 'dedos por esquina del cajón', min: FINGERS_RANGE.min, max: FINGERS_RANGE.max, visibleWhen: (p) => hasDrawers(p) && drawerBuild(p).corners === 'fingers', get: (p) => drawerBuild(p).fingers, set: (p, fingers) => withDrawers(p, { fingers }) }),
  ]),
  section('Cabecera', [
    choice({ key: 'headboard.style', label: 'Tipo', ariaLabel: 'Tipo de cabecera', ...fromLabels(BED_LABELS.headboard), get: (p) => p.headboard.style, set: withHeadboardStyle }),
    note('Un espacio cerrado a la altura de la almohada y repisas arriba.', (p) => p.headboard.style === 'storage', 'headboard.style'),
    note('Un respaldo del lado sin cajones y un brazo en cada extremo, a esta altura. Va sin patas.', isDaybed, 'headboard.style'),
    note(`Con un colchón de ${MATTRESS_THICKNESS / 10} cm, el respaldo queda a menos de ${BACKREST_RISE / 10} cm sobre él y no alcanza para recargarse: súbelo, o piensa en un colchón más delgado.`, lowBackrest, 'headboard.height'),
    numbers(
      2,
      [
        number({ key: 'headboard.height', label: 'Alto desde el piso', get: (p) => p.headboard.height, set: (p, height) => withHeadboard(p, { height }) }),
        number({ key: 'headboard.depth', label: 'Fondo', visibleWhen: deepHeadboard, get: (p) => p.headboard.depth || HEADBOARD_DEPTH, set: (p, depth) => withHeadboard(p, { depth }) }),
      ],
      (p) => p.headboard.style !== 'none',
    ),
    stepper({ key: 'headboard.shelves', label: 'Repisas', ariaLabel: 'repisas de la cabecera', min: 0, max: 4, visibleWhen: deepHeadboard, get: (p) => p.headboard.shelves, set: (p, shelves) => withHeadboard(p, { shelves }) }),
    yesNo({ key: 'headboard.cap', label: 'Copete', visibleWhen: (p) => p.headboard.style !== 'none', get: (p) => !!p.headboard.cap, set: (p, cap) => withHeadboard(p, { cap }) }),
    note(`Una tapa de triplay que remata la orilla de arriba y vuela ${CAP_OVERHANG / 10} cm hacia el colchón; por fuera queda al ras.`, (p) => p.headboard.style !== 'none' && !!p.headboard.cap, 'headboard.cap'),
    choice({ key: 'headboard.arms', label: 'Brazos', ...fromLabels(BED_LABELS.arms), visibleWhen: isDaybed, get: (p) => p.headboard.arms ?? 'square', set: (p, arms) => withHeadboard(p, { arms }) }),
    note('A cada brazo se le corta la esquina de arriba al frente. Es de vista: se compra y se arma igual.', (p) => isDaybed(p) && p.headboard.arms === 'sloped', 'headboard.arms'),
  ]),
  section('Armado', [...assemblyFields<BedPlan>(), note('La base de la cama se pega entera y se carga de canto, como el colchón. La cabecera, los brazos y el respaldo van aparte, y la plataforma se atornilla encima al final.', (p) => !!p.assembly && p.assembly !== 'glued', 'assembly'), note('Esta base mide más de 1.8 m por lado y no se dobla como el colchón: antes de pegarla, revisa que pase por la escalera o el elevador, o ármala en el cuarto.', wideBase, 'assembly')]),
]
