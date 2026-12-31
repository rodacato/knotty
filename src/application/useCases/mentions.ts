import type { Piece } from '../../domain/design/schema'

type NamedPiece = Pick<Piece, 'name' | 'role'>

const wordsOf = (text: string) => (text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}+|\n|[^\p{L}\s]/gu) ?? []).map((word) => word.replace(/(?<=[lnr])es$|s$/, ''))

/** What people call each structural piece besides its name on the design (docs/carpinteria/glosario.md). «Fondo» and «lado» are left out: they are mostly said of the depth and of a place. */
const BY_ROLE: Partial<Record<Piece['role'], string[]>> = {
  side: ['lateral', 'costado'],
  bottom: ['piso', 'base'],
  top: ['techo', 'cubierta', 'tapa'],
  back: ['trasera', 'respaldo', 'espalda', 'espaldar'],
  kick: ['zoclo', 'zocalo', 'rodapie', 'base'],
  apron: ['faldon', 'travesano', 'larguero', 'delantal', 'refuerzo', 'pata', 'base'],
  brace: ['refuerzo', 'travesano', 'liston', 'larguero', 'tira'],
}
const DIVIDER = ['divisor', 'division', 'separador', 'montante']
/** Legs, rails and the supports of a floor share the role of the dividers, so these go by the first word of the name. */
const NOT_DIVIDERS: Record<string, string[]> = {
  pata: ['base'],
  travesano: [],
  apoyo: ['soporte', 'refuerzo'],
}
/** Parts that hold nothing up: a request that mentions only these covers no structural piece. */
const OTHER_PARTS = ['repisa', 'entrepano', 'estante', 'anaquel', 'charola', 'puerta', 'cajon', 'gaveta', 'jaladera', 'manija', 'tirador', 'bisagra', 'corredera']
const VOCABULARY = [...Object.values(BY_ROLE).flat(), ...DIVIDER, ...Object.keys(NOT_DIVIDERS), ...Object.values(NOT_DIVIDERS).flat(), ...OTHER_PARTS]
/** After «de» these say where a piece is, not what it belongs to. */
const PLACES = new Set(wordsOf('atrás colgar columna frente hueco'))

/** Pieces that «trasera» places instead of naming the back: «las patas traseras», but not «la tapa trasera». */
const PLACED = new Set(['pata', 'faldon', 'travesano', 'larguero', 'liston', 'repisa', 'entrepano', 'estante', 'puerta', 'cajon'])

/** The nouns a piece answers to: the first of its name, those after «de» («Trasera de la cajonera»), and what else it is called. */
function nounsOf({ name, role }: NamedPiece): string[] {
  const words = wordsOf(name.replace(/ del? (?:las? |los )?/g, ' de '))
  const owners = words.filter((word, i) => words[i - 1] === 'de' && !PLACES.has(word))
  // «Travesaño 1» on a table and «Travesaño 1 de la base» on a cabinet go with the legs; the bed's «Travesaño izquierdo 1.1» carries the mattress.
  const legRail = /^Travesaño \d+(?: de la base)?$/.test(name)
  return [words[0], ...owners, ...(role === 'divider' ? (NOT_DIVIDERS[words[0]] ?? DIVIDER) : (BY_ROLE[role] ?? [])), ...(legRail ? ['pata'] : [])]
}

/**
 * Which structural pieces a request that takes something away covers: those it mentions, or all when it mentions none
 * («elimínalo»). It does not tell what is said of each: in «quita el zoclo y refuerza el respaldo» both are mentioned.
 * Reading that from the grammar failed on ordinary requests, and then let pieces nobody had mentioned go.
 */
export function mentionedBy(request: string, pieces: NamedPiece[]): (piece: NamedPiece) => boolean {
  const known = new Set([...VOCABULARY, ...pieces.flatMap(nounsOf)])
  const words = wordsOf(request)
  const said = new Set(words.filter((word, i) => known.has(word) && !(word === 'trasera' && PLACED.has(words[i - 1]))))
  return (piece) => !said.size || nounsOf(piece).some((noun) => said.has(noun))
}
