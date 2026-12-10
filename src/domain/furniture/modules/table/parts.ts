import { assemblyPart } from '../assembly'
import { lower } from '../common'
import { LEANING_LEG_STYLE_LABELS } from '../legs'
import { counted, woodPart, type Parts } from '../parts'
import { isDesk, MAX_END_INSET, TABLE_LABELS, type TablePlan } from './schema'

export const TABLE_PARTS: Parts<TablePlan> = {
  list: [
    {
      id: 'size',
      name: 'Uso y tamaño',
      side: 'outside',
      fields: ['use', 'dimensions.height', 'dimensions.width', 'dimensions.depth'],
      joints: [],
      summary: ({ use, dimensions: d }) => `${TABLE_LABELS.use[use].name}, ${d.height} de alto × ${d.width} de largo × ${d.depth} de fondo`,
    },
    woodPart(),
    assemblyPart(),
    { id: 'top', name: 'Cubierta', side: 'outside', fields: ['overhang', 'corners', 'cable'], joints: [], summary: (p) => (!p.overhang ? 'Al ras de las patas' : p.overhang > MAX_END_INSET ? `Sobresale ${p.overhang} mm a los lados y ${MAX_END_INSET} al frente${p.use === 'desk' ? '' : ' y atrás'}` : `Sobresale ${p.overhang} mm`) },
    { id: 'legs', name: 'Patas', side: 'outside', fields: ['legs', 'legStyle', 'stretcher'], joints: ['body', 'base'], jointsTitle: 'Uniones de las patas y la cubierta', summary: (p) => (p.legs === 'legs' && (p.legStyle ?? 'straight') !== 'straight' ? `Con ${LEANING_LEG_STYLE_LABELS[p.legStyle!].phrase}` : TABLE_LABELS.legs[p.legs].option) },
    {
      id: 'under',
      name: 'Abajo',
      nameOf: (p) => (isDesk(p) ? 'Cajonera' : 'Abajo'),
      side: 'outside',
      fields: ['pedestal.side', 'pedestal.drawers', 'pedestal.pulls', 'shelf'],
      joints: ['drawers', 'back'],
      jointsTitle: 'Uniones de la cajonera',
      summary: (p) =>
        isDesk(p) ? (p.pedestal.side === 'none' ? 'Sin cajonera' : `${counted(p.pedestal.drawers, 'cajón', 'cajones')}, ${lower(TABLE_LABELS.pedestal[p.pedestal.side].phrase)}`) : p.shelf ? 'Con repisa baja' : 'Sin repisa baja',
    },
  ],
  ofPiece(piece) {
    if (piece.id === 'top') return 'top'
    if (piece.id.startsWith('ped-') || piece.role.startsWith('drawer-') || piece.id === 'low-shelf') return 'under'
    return 'legs'
  },
}
