import { endAt, extent, partway, ref, startAt } from '../../../design/builders'
import type { Extent, FaceRef, Piece, Position } from '../../../design/schema'
import { CAP_OVERHANG, LEDGER, LEG_WIDTH, MATTRESS_LIP, SLAT, SLAT_PLAY, SLAT_RECESS, legLayers, wholeNear } from '../common'
import { styled } from '../legs'
import { faceOf, legRails, type Layout } from './layout'
import { COMPARTMENT, HEAD_SHELF_LOAD, hasDrawers, type Edge } from './schema'

/** Legs stand inside the frame, floor to platform, against the faces they are screwed to: one screwed only to a lower edge swings like a hinge (estructura.md §2.1). */
export function legs(l: Layout): Piece[] {
  const { headEnd, plan } = l
  const pieces: Piece[] = []
  const sides = [
    ['left', 'izquierda', extent(null, ref('side-left-1.z0'), LEG_WIDTH), 'start'],
    ['right', 'derecha', extent(ref('side-right-1.z1'), null, LEG_WIDTH), 'end'],
  ] as const
  // Only what shows under the frame is tapered: above it the leg is face to face with the boards it is screwed to.
  const inFrame = plan.height - (l.slatted ? SLAT_RECESS : l.t) - plan.legHeight
  const middle = legRails(l)
  for (const [side, words, z, inner] of sides) {
    const y = extent(ref('furniture.y0'), ref(l.under(side)))
    const leg = (id: string, name: string, first: Extent, towards: 'right' | 'left') => pieces.push(...styled(legLayers(plan.material, id, name, first, towards, y, z), plan.legStyle, inner, inFrame))
    leg(`leg-head-${side}`, `Pata de la cabecera ${words}`, startAt(ref(headEnd)), 'right')
    leg(`leg-foot-${side}`, `Pata del pie ${words}`, endAt(ref(`${l.foot}.x0`)), 'left')
    middle.forEach((rail, i) => leg(`leg-middle-${side}-${i + 1}`, `Pata intermedia ${words} ${middle.length > 1 ? `${i + 1} ` : ''}`.trim(), startAt(ref(`rail-${side}-1-${rail}.x1`)), 'right'))
  }
  if (!l.spineLegs) return pieces
  // A third row under the spine, a leg beside each one of a side: the spine rests on them instead of hanging from the boards at its ends.
  const y = extent(ref('furniture.y0'), ref(l.under('left')))
  const z = extent(ref('spine.z1'), null, LEG_WIDTH)
  const central = (id: string, name: string, first: Extent, towards: 'right' | 'left') => pieces.push(...styled(legLayers(plan.material, id, name, first, towards, y, z), plan.legStyle, 'end', inFrame))
  central('leg-head-spine', 'Pata central de la cabecera', startAt(ref(headEnd)), 'right')
  central('leg-foot-spine', 'Pata central del pie', endAt(ref(`${l.foot}.x0`)), 'left')
  middle.forEach((rail, i) => central(`leg-middle-spine-${i + 1}`, `Pata central intermedia ${middle.length > 1 ? `${i + 1} ` : ''}`.trim(), startAt(ref(`rail-left-1-${rail}.x1`)), 'right'))
  return pieces
}

/** A daybed's arm with its top front corner sawn off, the front being the side its backrest is not on. */
const armSlants = (l: Layout): Pick<Piece, 'slants'> => (l.slope ? { slants: [{ x: null, y: { from: 'end', length: l.slope.drop }, z: { from: l.back === 'right' ? 'end' : 'start', length: l.slope.run } }] } : {})
/** The cap of an arm stops where the slope starts. */
const armCapZ = (l: Layout): Extent => {
  const run = l.slope?.run ?? 0
  return l.back === 'right' ? extent(ref('furniture.z0'), ref('furniture.z1', -run)) : extent(ref('furniture.z0', run), ref('furniture.z1'))
}
const slopeNotes = (l: Layout): string[] =>
  l.slope
    ? [`Brazos con el frente en diagonal: a cada brazo se le corta la esquina de arriba al frente, ${l.slope.run} mm a lo largo y ${l.slope.drop} mm hacia abajo, con sierra circular y guía. La maderería entrega el rectángulo${l.capped ? ', y el copete del brazo llega hasta donde empieza el corte' : ''}.`]
    : l.daybed && l.plan.headboard.arms === 'sloped'
      ? ['Los brazos son muy bajos para cortarles el frente en diagonal: quedan rectos. Sube el respaldo.']
      : []

/** The headboard: a plain board, or a shallow box open toward the mattress, with shelves and, for storage, a closed compartment at pillow height. */
export function headboard(l: Layout): { pieces: Piece[]; notes: string[] } {
  const { plan, t, hd, style } = l
  // The headboard is its own part: its floor is level with the platform but is not where the mattress goes.
  const panel = (p: Parameters<typeof l.panel>[0]) => l.panel({ group: 'headboard', ...p })
  const whole = { y: extent(ref('furniture.y0'), l.top) }
  const capNotes = l.capMissed ? ['La cabecera es muy baja para el copete: queda a la altura del colchón. Súbela o quítale el copete.'] : []
  const fullWidth = extent(ref('furniture.z0'), ref('furniture.z1'))
  const cap = (reach: number): Piece[] => (l.capped ? [panel({ id: 'head-cap', name: l.daybed ? 'Copete del brazo de la cabecera' : 'Copete de la cabecera', role: 'top', normal: 'y', x: extent(ref('furniture.x0'), ref('furniture.x0', reach + CAP_OVERHANG)), y: endAt(ref('furniture.y1')), z: l.daybed ? armCapZ(l) : fullWidth, grain: 'length', edges: ['front', 'back', 'right'] })] : [])
  if (l.flat) return { pieces: [panel({ id: 'headboard', name: l.daybed ? 'Brazo de la cabecera' : 'Cabecera', role: 'side', normal: 'x', x: startAt(ref('furniture.x0')), ...whole, z: fullWidth, grain: 'length', ...armSlants(l) }), ...cap(t)], notes: [...capNotes, ...slopeNotes(l)] }
  if (!l.deep) return { pieces: [], notes: [] }

  const storage = style === 'storage'
  const between = extent(ref('head-side-right.z1'), ref('head-side-left.z0'))
  const inside = extent(ref('head-back.x1'), ref('furniture.x0', hd))
  const across = extent(ref('furniture.x0'), ref('furniture.x0', hd))
  const shelfFloor: FaceRef = storage ? 'head-sep.y1' : 'head-bottom.y1'
  // The compartment is closed by a board in front, so its floor and lid stop behind it.
  const inner = storage ? extent(ref('head-back.x1'), ref('head-cover.x0')) : inside
  const n = plan.headboard.shelves
  const bays = l.headBays
  // A divider stands between two bays, from the shelves' floor to the top and behind the compartment's front; each bay's shelves go from one upright to the next.
  const dividerAt = (b: number) => partway('head-side-right.z1', 'head-side-left.z0', b / bays, -t / 2)
  const bay = (b: number) => extent(b === 1 ? ref('head-side-right.z1') : ref(`head-div-${b - 1}.z1`), b === bays ? ref('head-side-left.z0') : ref(`head-div-${b}.z0`))
  const named = (name: string, b: number) => (bays === 1 ? name : `${name}, tramo ${b}`)
  const compartment = [
    panel({ id: 'head-sep', name: 'Tapa del compartimento', role: 'shelf', normal: 'y', x: inner, y: startAt(ref('head-bottom.y1', COMPARTMENT)), z: between, load: 'medium' }),
    panel({ id: 'head-cover', name: 'Frente del compartimento', role: 'other', normal: 'x', x: endAt(ref('furniture.x0', hd)), y: extent(ref('head-bottom.y0'), ref('head-sep.y1')), z: between, grain: 'length' }),
  ]
  return {
    pieces: [
      panel({ id: 'head-side-left', name: 'Costado izquierdo de la cabecera', role: 'side', normal: 'z', x: across, ...whole, z: endAt(ref('furniture.z1')) }),
      panel({ id: 'head-side-right', name: 'Costado derecho de la cabecera', role: 'side', normal: 'z', x: across, ...whole, z: startAt(ref('furniture.z0')) }),
      panel({ id: 'head-back', name: 'Fondo de la cabecera', role: 'back', normal: 'x', x: startAt(ref('furniture.x0')), ...whole, z: between, grain: 'length' }),
      panel({ id: 'head-top', name: 'Techo de la cabecera', role: 'top', normal: 'y', x: inside, y: endAt(l.top), z: between }),
      panel({ id: 'head-bottom', name: 'Piso de la cabecera', role: 'bottom', normal: 'y', x: inner, y: endAt(ref('furniture.y0', plan.height)), z: between, load: 'medium' }),
      ...(storage ? compartment : []),
      ...Array.from({ length: bays - 1 }, (_, i) => i + 1).map((b) =>
        panel({ id: `head-div-${b}`, name: bays === 2 ? 'Divisor de la cabecera' : `Divisor ${b} de la cabecera`, role: 'divider', normal: 'z', x: inner, y: extent(ref(shelfFloor), ref('head-top.y0')), z: startAt(dividerAt(b)) }),
      ),
      ...Array.from({ length: n }, (_, i) => i + 1).flatMap((k) =>
        Array.from({ length: bays }, (_, i) => i + 1).map((b) =>
          panel({ id: bays === 1 ? `head-shelf-${k}` : `head-shelf-${k}-${b}`, name: named(`Repisa ${k} de la cabecera`, b), role: 'shelf', normal: 'y', x: inside, y: startAt(partway(shelfFloor, 'head-top.y0', k / (n + 1), -t / 2)), z: bay(b), load: HEAD_SHELF_LOAD, support: 'fixed' }),
        ),
      ),
      ...cap(hd),
    ],
    notes: [...(storage && plan.headboard.height - plan.height < COMPARTMENT + (l.capped ? 3 : 2) * t ? ['La cabecera es baja para un compartimento arriba de la base: súbela o hazla librero.'] : []), ...capNotes],
  }
}

/** Where each slat starts along the bed, from its head: one against each end board, and as many between as keep every gap within the widest. */
function slatsAt(l: Layout): number[] {
  const { size, deep, hd, t } = l
  const from = deep ? hd : t
  const run = size.width - t - from - SLAT.width
  const steps = Math.ceil(run / (SLAT.width + SLAT.gap))
  return Array.from({ length: steps + 1 }, (_, k) => from + (run * k) / steps)
}

/** What a base of slats says to whoever builds it: how many, how far apart, what they rest on and where they are screwed. */
export function slatNotes(l: Layout): string[] {
  if (!l.slatted) return []
  const at = slatsAt(l)
  const gap = Math.round(at[1] - at[0] - SLAT.width)
  return [
    `Base de ${at.length} tablillas de ${SLAT.width} mm de ancho, con ${gap} mm de hueco entre una y otra. Van embutidas entre los costados, ${SLAT_RECESS} mm abajo de su canto, sobre un listón de ${LEDGER.layers} capas pegado y atornillado por dentro; cada una es ${2 * SLAT_PLAY} mm más corta que el hueco, que se mide con la base ya armada, y se atornilla a la espina, nunca va suelta. Se cortan con la veta a lo largo de la tablilla. Sin el colchón encima no te pares ni te hinques en una sola: el colchón es el que reparte el peso.${l.runners ? ' Como la cama es ancha, llevan un larguero a media distancia de cada lado.' : ''}${hasDrawers(l.plan) ? ' Sobre los cajones el listón va en un larguero corrido, y entre las tablillas cae polvo a los cajones.' : ''}${l.lips.length ? ` El tope del colchón son las mismas tablas de la base, que suben ${MATTRESS_LIP} mm más.` : ''}`,
  ]
}

/** The base: head and foot ends, the platform on top and a spine down the middle. */
export function base(l: Layout): Piece[] {
  const { plan, panel, t, hd, style, deep, frameY0, headEnd, middle, foot } = l
  // Around slats the ends rise to where the mattress rests, and past it where they are its lip; a headboard with shelves keeps its own floor over the head end.
  const endY = (edge: Edge, rises = l.slatted) => extent(frameY0, rises ? l.rim(edge) : ref('furniture.y0', plan.height - t))
  const across = extent(ref('furniture.z0'), ref('furniture.z1'))
  // A daybed's platform sits inside its backrest and arms; any other platform lies over the base's ends and sides.
  const zFrom: Position = l.daybed && l.back === 'right' ? ref('side-right-1.z1') : ref('furniture.z0')
  const zTo: Position = l.daybed && l.back === 'left' ? ref('side-left-1.z0') : ref('furniture.z1')
  const headPanel = panel({ id: 'head-panel', name: 'Cabecero de la base', role: 'side', normal: 'x', x: deep ? endAt(ref('furniture.x0', hd)) : startAt(ref('furniture.x0')), y: endY('head', l.slatted && !deep), z: deep ? extent(ref('head-side-right.z1'), ref('head-side-left.z0')) : across })
  const platform = { role: 'bottom', normal: 'y', x: extent(ref(style === 'none' ? 'head-panel.x0' : headEnd), ref(l.daybed ? 'foot-arm.x0' : 'furniture.x1')), y: endAt(ref('furniture.y0', plan.height)), load: 'heavy', grain: 'length' } as const
  return [
    ...(l.flat ? [] : [headPanel]),
    l.daybed
      ? panel({ id: 'foot-arm', name: 'Brazo del pie', role: 'side', normal: 'x', x: endAt(ref('furniture.x1')), y: extent(ref('furniture.y0'), l.top), z: across, grain: 'length', ...armSlants(l) })
      : panel({ id: 'foot-panel', name: 'Piecero', role: 'side', normal: 'x', x: endAt(ref('furniture.x1')), y: endY('foot'), z: across }),
    ...(l.slatted
      ? slatsAt(l).map((at, k) =>
          panel({ id: `slat-${k + 1}`, name: `Tablilla ${k + 1}`, ...platform, x: extent(ref('furniture.x0', at), null, SLAT.width), y: endAt(ref('furniture.y0', plan.height - SLAT_RECESS + t)), z: extent(ref('furniture.z0', l.inset('right') + SLAT_PLAY), ref('furniture.z1', -l.inset('left') - SLAT_PLAY)), edges: [] }),
        )
      : l.split
        ? [
            panel({ id: 'platform-left', name: 'Plataforma izquierda', ...platform, z: extent(ref('furniture.z0', middle), zTo) }),
            panel({ id: 'platform-right', name: 'Plataforma derecha', ...platform, z: extent(zFrom, ref('furniture.z0', middle)) }),
          ]
        : [panel({ id: 'platform', name: 'Plataforma', ...platform, z: extent(zFrom, zTo) })]),
    panel({ id: 'spine', name: 'Espina central', role: 'divider', normal: 'z', x: extent(ref(headEnd), ref(`${foot}.x0`)), y: extent(frameY0, ref(l.under('left'))), z: startAt(ref('furniture.z0', wholeNear(middle - t / 2))), grain: 'length' }),
  ]
}

/** Above the platform: a lip on each open edge, the side ones running the whole length; a daybed's caps on its foot arm and backrest. */
export function trim(l: Layout): Piece[] {
  const { plan } = l
  const has = (e: Edge) => l.lips.includes(e)
  const y = extent(ref('furniture.y0', plan.height), null, MATTRESS_LIP)
  const along = extent(ref(plan.headboard.style === 'none' ? 'furniture.x0' : l.headEnd), ref(l.daybed ? 'foot-arm.x0' : 'furniture.x1'))
  const between = extent(ref(has('right') ? 'lip-right.z1' : 'furniture.z0'), ref(has('left') ? 'lip-left.z0' : 'furniture.z1'))
  const lip = (id: string, name: string, at: Pick<Piece, 'normal' | 'x' | 'z'>) => l.panel({ id, name: `Tope del colchón ${name}`, role: 'brace', ...at, y, grain: 'length', edges: ['top'] })
  // Around slats the boards of the base rise to be the lip themselves: there is no platform for a strip to stand on.
  const lips = l.slatted ? [] : [
    ...(has('left') ? [lip('lip-left', 'izquierdo', { normal: 'z', x: along, z: faceOf('left') })] : []),
    ...(has('right') ? [lip('lip-right', 'derecho', { normal: 'z', x: along, z: faceOf('right') })] : []),
    ...(has('head') ? [lip('lip-head', 'de la cabecera', { normal: 'x', x: startAt(ref('furniture.x0')), z: between })] : []),
    ...(has('foot') ? [lip('lip-foot', 'del pie', { normal: 'x', x: endAt(ref('furniture.x1')), z: between })] : []),
  ]
  if (!l.daybed || !l.capped) return lips
  const backrest = `side-${l.back}-1`
  const panel = (p: Pick<Piece, 'id' | 'name' | 'x' | 'z' | 'edges'>) => l.panel({ group: 'headboard', role: 'top', normal: 'y', y: endAt(ref('furniture.y1')), grain: 'length', ...p })
  return [
    ...lips,
    panel({ id: 'foot-cap', name: 'Copete del brazo del pie', x: extent(ref('foot-arm.x0', -CAP_OVERHANG), ref('furniture.x1')), z: armCapZ(l), edges: ['front', 'back', 'left'] }),
    panel({
      id: 'back-cap',
      name: 'Copete del respaldo',
      x: extent(ref('head-cap.x1'), ref('foot-cap.x0')),
      z: l.back === 'left' ? extent(ref(`${backrest}.z0`, -CAP_OVERHANG), ref('furniture.z1')) : extent(ref('furniture.z0'), ref(`${backrest}.z1`, CAP_OVERHANG)),
      edges: [l.back === 'left' ? 'back' : 'front'],
    }),
  ]
}
