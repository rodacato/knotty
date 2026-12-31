import { describe, expect, it } from 'vitest'
import type { Piece } from '../../domain/design/schema'
import { mentionedBy } from './mentions'

/** Names as the modules write them. */
const PIECES: Pick<Piece, 'name' | 'role'>[] = [
  { name: 'Costado izquierdo de la cabecera', role: 'side' },
  { name: 'Lateral izquierdo', role: 'side' },
  { name: 'Zoclo', role: 'kick' },
  { name: 'Zoclo de la cajonera', role: 'kick' },
  { name: 'Faldón del frente', role: 'apron' },
  { name: 'Pata trasera derecha (capa 1)', role: 'divider' },
  { name: 'Divisor 1', role: 'divider' },
  { name: 'Travesaño 1 de la base', role: 'divider' },
  { name: 'Travesaño 2', role: 'divider' },
  { name: 'Faldón de atrás', role: 'apron' },
  { name: 'Travesaño izquierdo 1.1', role: 'divider' },
  { name: 'Separador central', role: 'divider' },
  { name: 'Techo de la cabecera', role: 'top' },
  { name: 'Copete de la cabecera', role: 'top' },
  { name: 'Trasera de la columna 1', role: 'back' },
]
const ALL = PIECES.map((p) => p.name)
const KICKS = ['Zoclo', 'Zoclo de la cajonera']
const BACK = 'Trasera de la columna 1'

const LEGS = ['Faldón del frente', 'Faldón de atrás', 'Pata trasera derecha (capa 1)', 'Travesaño 1 de la base', 'Travesaño 2']

const CASES: { request: string; covers: string[] }[] = [
  { request: 'Quita el zoclo y también hazlo más alto', covers: KICKS },
  { request: 'El zoclo no me gusta, ¿lo puedes quitar?', covers: KICKS },
  { request: 'Quita el zócalo del frente', covers: KICKS },
  { request: 'Quita el zoclo y déjalo de 300 mm de fondo', covers: KICKS },
  { request: 'Quita el zoclo\ny el respaldo por favor', covers: [...KICKS, BACK] },
  { request: 'Quita zoclo, trasera y repisas', covers: [...KICKS, BACK] },
  { request: 'Quita el zoclo y refuerza el respaldo', covers: [...KICKS, BACK] },
  { request: 'Quita la cajonera', covers: ['Zoclo de la cajonera'] },
  { request: 'Quita la cabecera', covers: ['Costado izquierdo de la cabecera', 'Techo de la cabecera', 'Copete de la cabecera'] },
  { request: 'Quita las patas y ponle ruedas', covers: LEGS },
  { request: 'Quita las patas traseras', covers: LEGS },
  { request: 'Quita la base', covers: [...KICKS, ...LEGS.filter((name) => name !== 'Travesaño 2')] },
  { request: 'Quita el divisor', covers: ['Divisor 1', 'Separador central'] },
  { request: 'Quita el copete', covers: ['Copete de la cabecera'] },
  { request: 'Quita la tapa trasera', covers: [BACK, 'Techo de la cabecera', 'Copete de la cabecera'] },
  { request: 'Quita:\nzoclo\ntrasera', covers: [...KICKS, BACK] },
  { request: 'Quita el fondo', covers: ALL },
  { request: 'Quita la repisa de atrás', covers: [] },
  { request: 'Quita un anaquel', covers: [] },
  { request: 'Quita las jaladeras', covers: [] },
  { request: 'Quita una columna', covers: ALL },
  { request: 'Elimínalo', covers: ALL },
]

describe('mentionedBy: which pieces a request to take something away covers', () => {
  it.each(CASES)('«$request»', ({ request, covers }) => {
    expect(PIECES.filter(mentionedBy(request, PIECES)).map((p) => p.name).sort()).toEqual([...covers].sort())
  })
})
