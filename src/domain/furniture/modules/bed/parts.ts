import { assemblyPart } from '../assembly'
import { LEG_STYLE_LABELS } from '../legs'
import { counted, woodPart, type Parts } from '../parts'
import { BED_LABELS, drawerBuild, hasDrawers, isDaybed, type BedPlan } from './schema'

/** A bed has no outside measures of its own: they come from the mattress, which is its first part. Its drawers are edited from inside, where their boxes show (UI-77). */
export const BED_PARTS: Parts<BedPlan> = {
  list: [
    { id: 'mattress', name: 'Colchón', side: 'outside', fields: ['mattress', 'height', 'platform', 'lip'], joints: [], summary: (p) => `${BED_LABELS.mattress[p.mattress].option}, base de ${p.height} mm de alto${p.platform === 'slats' ? ', de tablillas' : ''}${p.lip ? ', con tope' : ''}` },
    woodPart(),
    assemblyPart(),
    {
      id: 'base',
      name: 'Base',
      side: 'outside',
      fields: ['legs', 'legHeight', 'legStyle'],
      joints: ['body', 'base'],
      jointsTitle: 'Uniones del armazón',
      summary: (p) => (hasDrawers(p) ? 'Sobre el zoclo de los cajones' : p.legs === 'legs' ? `Sobre ${LEG_STYLE_LABELS[p.legStyle ?? 'straight'].phrase} de ${p.legHeight} mm` : 'Directo en el piso'),
    },
    {
      id: 'drawers',
      name: 'Cajones',
      side: 'inside',
      fields: ['drawers.side', 'drawers.count', 'drawers.position', 'drawers.mount', 'drawers.style', 'drawers.pulls', 'drawers.corners', 'drawers.fingers'],
      joints: ['drawers'],
      jointsTitle: 'Uniones de las cajas de los cajones',
      summary: (p) => (hasDrawers(p) ? `${counted(p.drawers.count, 'cajón', 'cajones')} por lado, ${BED_LABELS.drawerSide[p.drawers.side].phrase.replace('cajones ', '')}, ${BED_LABELS.drawerMount[drawerBuild(p).mount].phrase}` : 'Sin cajones'),
    },
    {
      id: 'headboard',
      name: 'Cabecera',
      side: 'outside',
      fields: ['headboard.style', 'headboard.height', 'headboard.depth', 'headboard.shelves', 'headboard.cap', 'headboard.arms'],
      joints: ['back'],
      jointsTitle: 'Uniones de la cabecera',
      summary: (p) => (p.headboard.style === 'none' ? 'Sin cabecera' : `${BED_LABELS.headboard[p.headboard.style].option}, de ${p.headboard.height} mm desde el piso${p.headboard.cap ? ', con copete' : ''}${isDaybed(p) && p.headboard.arms === 'sloped' ? ', brazos en diagonal' : ''}`),
    },
  ],
  ofPiece(piece) {
    if (piece.id.startsWith('head') || piece.id === 'foot-arm' || piece.id.endsWith('-cap') || piece.role === 'back') return 'headboard'
    if (piece.id.startsWith('lip-')) return 'mattress'
    if (piece.role.startsWith('drawer-') || /^(div|kick)-(left|right)/.test(piece.id)) return 'drawers'
    if (piece.id.startsWith('platform') || /^slat-\d+$/.test(piece.id)) return 'mattress'
    return 'base'
  },
}
