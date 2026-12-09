import { describe, expect, it } from 'vitest'
import saved from './state-v1.fixture.json'
import { Design } from '../design/schema'
import { migrateDesign, migrateState } from './migrate'
import { DEFAULT_CONSTRUCTION } from '../furniture/modules/cabinet'
import { currentDesign, DesignState } from './state'
import { analyze } from '../checks/analysis'
import { testCatalog } from '../furniture/fixtures/catalog.test-util'

// A session saved by format 1, made with the simulated expert and completed by hand with what it does not produce:
// photos the expert asked for, a carpenter's opinion with problems and every kind of operation.

const SPANISH_KEYS = [
  'formato', 'medidas', 'versiones', 'actual', 'requisitos', 'decisiones', 'miniaturas', 'propuesta', 'dictamen', 'diseno', 'resumen', 'motivo',
  'operaciones', 'fecha', 'origen', 'esquema', 'nombre', 'dimensiones', 'anclajeMuro', 'piezas', 'uniones', 'observaciones', 'rol', 'veta', 'carga',
  'apoyo', 'cantos', 'grupo', 'confianza', 'desde', 'hasta', 'largo', 'tipo', 'mas', 'pegamento', 'penetracion', 'herrajes', 'herrajeId', 'cantidad',
  'autor', 'texto', 'preguntas', 'opciones', 'respondida', 'fotosPedidas', 'angulo', 'miniatura', 'respuestas', 'sugerencias', 'criticos',
  'firma', 'veredicto', 'comprobaciones', 'carpintero', 'titulo', 'estado', 'detalle', 'pedido', 'imposible', 'problemas', 'gravedad', 'consejos',
  'tema', 'proveedor', 'modelo', 'eje', 'cota', 'extremo', 'valor', 'regla', 'union', 'pieza', 'nuevoId', 'izquierda', 'derecha', 'abajo', 'arriba',
  'frente', 'fondo', 'materialFondo', 'ancho', 'alto',
]

function keys(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keys(v, found))
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      found.add(k)
      // Plans were already in English; their keys are not the saved format's.
      if (k !== 'plan') keys(v, found)
    }
  return found
}

describe('migrateState', () => {
  const migrated = DesignState.safeParse(migrateState(saved))

  it('reads a format 1 session as the current format', () => {
    expect(migrated.error?.issues).toBeUndefined()
    expect(migrated.data?.format).toBe(9)
  })

  it('translates the codes kept inside strings: accepted findings, the tray, the trace, checks and photo angles', () => {
    const older = structuredClone(saved) as typeof saved & { trace: unknown[]; tray: unknown[] }
    older.trace.push({ at: '', step: 'adjust', subject: null, attempt: 0, seconds: 1, outputTokens: null, promptId: null, outcome: 'invalid', errors: [{ code: 'E_TRASLAPE', message: 'x' }], repairs: [] })
    older.tray.push({ id: 'notice:finding:critico:R1_FLECHA:piso+R1_FLECHA:techo', kind: 'notice', text: 'x', label: 'x', answers: null })
    const answered = older.chat[1] as { respuestas: string[] }
    answered.respuestas = ['p0', 'f:interior']
    const state = DesignState.parse(migrateState(older))
    expect(state.accepted[0].key).toBe('R1_SAG:piso')
    expect(state.tray.at(-1)?.id).toBe('notice:finding:critical:R1_SAG:piso+R1_SAG:techo')
    expect(state.trace.at(-1)?.errors[0].code).toBe('E_OVERLAP')
    expect(state.review?.checks.map((c) => c.id)).toEqual(['measures', 'sheet', 'structure', 'strips', 'confirmed', 'margin'])
    expect(state.thumbnails[0].view).toBe('front')
    expect(state.chat[1].answers).toEqual(['p0', 'f:inside'])
  })

  it('leaves no Spanish field names behind', () => {
    const left = [...keys(migrated.data)].filter((k) => SPANISH_KEYS.includes(k))
    expect(left).toEqual([])
  })

  it('keeps the design: the same pieces, joints and geometry', () => {
    const state = migrated.data!
    const before = saved.versiones.find((v) => v.n === saved.actual)!.diseno
    const design = currentDesign(state)
    expect(design.pieces.map((p) => p.id)).toEqual(before.piezas.map((p) => p.id))
    expect(design.joints.map((u) => u.id)).toEqual(before.uniones.map((u) => u.id))
    expect(design.dimensions).toEqual({ width: before.dimensiones.ancho, height: before.dimensiones.alto, depth: before.dimensiones.fondo })
    expect(JSON.stringify([state.versions, state.proposal])).not.toContain('mueble.')
    const analysis = analyze(design, testCatalog, state.requirements)
    expect(analysis.geo?.boxes.size).toBe(before.piezas.length)
  })

  it('translates values too: roles, joints, operations, verdicts and who wrote each message', () => {
    const state = migrated.data!
    const roles = new Set(currentDesign(state).pieces.map((p) => p.role))
    expect([...roles].every((r) => ['side', 'bottom', 'top', 'shelf', 'back', 'kick'].includes(r))).toBe(true)
    expect(state.chat.map((m) => m.author)).toEqual(saved.chat.map((m) => (m.autor === 'usuario' ? 'user' : 'expert')))
    expect(state.proposal?.operations[0].op).toBe('resizeFurniture')
    expect(state.versions[0].origin).toMatchObject({ provider: 'simulated', promptId: 'simulated@1' })
    expect(state.review).toMatchObject({ verdict: 'needs-changes', carpenter: { verdict: 'needs-changes', problems: [{ severity: 'medium' }], tips: ['Mide el espesor real'] } })
    expect(state.review?.checks[0]).toMatchObject({ status: 'fail', impossible: true })
    const extras = state.versions.at(-1)!.extras
    expect(extras.map((o) => o.op)).toEqual([
      'addPiece', 'removePiece', 'removeGroup', 'duplicatePiece', 'resize', 'move', 'distribute', 'changeMaterial',
      'changeProperties', 'addJoint', 'changeJoint', 'removeJoint', 'resizeFurniture', 'setWallAnchored', 'addDrawer',
    ])
    expect(extras[0]).toMatchObject({ piece: { support: 'movable', confidence: 'low', load: 'light', grain: 'width', y: { from: { type: 'between', offset: -9 } } } })
    expect(extras[9]).toMatchObject({ joint: { type: 'pocket-screw', glue: true, hardware: [{ hardwareId: 'screw-8x2', count: 2 }] } })
    expect(extras[14]).toMatchObject({ group: 'cajon-1', left: 'lat-izq.x1', back: 'trasera.z1', bottomMaterial: 'TR6' })
  })

  it('renames the accepted-risks check saved by format 5', () => {
    const v5 = { ...structuredClone(migrated.data!), format: 5 }
    v5.review!.checks.push({ id: 'aceptados', title: 'Aceptado por ti', status: 'warning', detail: 'x', pieces: [], request: null, impossible: false })
    const state = DesignState.parse(migrateState(v5))
    expect(state.format).toBe(9)
    expect(state.review?.checks.map((c) => c.id)).toEqual(['measures', 'sheet', 'structure', 'strips', 'confirmed', 'margin', 'accepted'])
  })

  it('names the kind of a cabinet plan saved by format 6, and leaves the bed and table plans as they were', () => {
    const cabinet = { name: 'Librero', dimensions: { width: 600, height: 1800, depth: 300 }, material: 'T18', base: 'kick', wallMounted: true, construction: DEFAULT_CONSTRUCTION, columns: [{ width: 1, cells: [{ height: 1, content: 'open', shelves: 4, doors: null }] }] }
    const bed = { kind: 'bed', name: 'Cama', mattress: 'individual', material: 'T18', height: 400, drawers: { side: 'none', count: 0, position: 'head' }, headboard: { style: 'plain', height: 1100, depth: 0, shelves: 0 } }
    const v6 = structuredClone(migrated.data!) as unknown as { format: number; versions: { plan: unknown }[]; proposal: { plan: unknown } }
    v6.format = 6
    v6.versions[0].plan = cabinet
    v6.versions.at(-1)!.plan = bed
    v6.proposal.plan = cabinet
    const state = DesignState.parse(migrateState(JSON.parse(JSON.stringify(v6))))
    expect(state.format).toBe(9)
    expect(state.versions[0].plan).toEqual({ kind: 'cabinet', legHeight: 150, ...cabinet })
    expect(state.versions.at(-1)!.plan).toEqual({ ...bed, legs: 'none', legHeight: 150 })
    expect(state.proposal?.plan).toEqual({ kind: 'cabinet', legHeight: 150, ...cabinet })
    // What is saved again reads back the same.
    expect(DesignState.parse(migrateState(JSON.parse(JSON.stringify(state))))).toEqual(state)
  })

  it('keeps what format 7 accepted, without its severity and at version 1 of its rule', () => {
    const v7 = { ...structuredClone(migrated.data!), format: 7, accepted: [{ key: 'R5_RACKING:side-l', title: 'Escuadrado', at: '2026-09-20T10:00:00Z' }] }
    const state = DesignState.parse(migrateState(JSON.parse(JSON.stringify(v7))))
    expect(state.format).toBe(9)
    expect(state.accepted).toEqual([{ key: 'R5_RACKING:side-l', title: 'Escuadrado', at: '2026-09-20T10:00:00Z', severity: null, version: 1 }])
  })

  it("reads format 8's thumbnail angle as its view and drops the expert's photo requests", () => {
    const v8 = {
      ...structuredClone(migrated.data!),
      format: 8,
      thumbnails: [{ angle: 'three-quarter', dataUrl: 'data:a' }, { angle: 'desconocido', dataUrl: 'data:b' }],
      chat: migrated.data!.chat.map((m) => ({ ...m, requestedPhotos: [{ angle: 'inside', reason: 'Para ver la trasera' }] })),
    }
    const state = DesignState.parse(migrateState(JSON.parse(JSON.stringify(v8))))
    expect(state.format).toBe(9)
    expect(state.thumbnails).toEqual([{ view: 'three-quarter', dataUrl: 'data:a' }, { view: null, dataUrl: 'data:b' }])
    expect(state.chat.some((m) => 'requestedPhotos' in m)).toBe(false)
  })

  it('leaves the current format as it is', () => {
    expect(migrateState(migrated.data)).toBe(migrated.data)
  })
})

describe('migrateDesign', () => {
  it('migrates a format 1 design with Spanish keys, hardware ids and mueble faces', () => {
    const v1Design = saved.versiones.find((v) => v.n === saved.actual)!.diseno
    const migrated = Design.safeParse(migrateDesign(v1Design))
    expect(migrated.error?.issues).toBeUndefined()
    expect(migrated.success).toBe(true)
    expect(JSON.stringify(migrated.data)).not.toContain('mueble.')
    expect(migrated.data?.joints.some((j) => j.hardware.some((h) => h.hardwareId.startsWith('tornillo-')))).toBe(false)
  })

  it('migrates format 3 hardware ids and format 4 mueble faces on English designs', () => {
    const current = currentDesign(DesignState.parse(migrateState(saved)))
    const legacy = structuredClone(current)
    legacy.joints[0].hardware = [{ hardwareId: 'tornillo-8x2', count: 4 }]
    legacy.pieces[0].x = { from: { type: 'ref', ref: 'mueble.x0', offset: 0 }, to: null, length: null }

    const parsed = Design.parse(migrateDesign(legacy))
    expect(parsed.joints[0].hardware[0].hardwareId).toBe('screw-8x2')
    expect(parsed.pieces[0].x.from).toEqual({ type: 'ref', ref: 'furniture.x0', offset: 0 })
  })

  it('is idempotent on current designs and returns non-objects unchanged', () => {
    const current = currentDesign(DesignState.parse(migrateState(saved)))
    const once = migrateDesign(current)
    const twice = migrateDesign(once)
    expect(once).toEqual(current)
    expect(twice).toEqual(once)
    expect(Design.safeParse(twice).success).toBe(true)
    expect(migrateDesign(null)).toBeNull()
    expect(migrateDesign('invalid')).toBe('invalid')
    expect(migrateDesign([1, 2])).toEqual([1, 2])
  })

  it('ignores prototype keys and avoids Object.prototype lookups on values and answer keys', () => {
    const raw = JSON.parse('{"__proto__":{"polluted":true},"constructor":"keep-ctor","toString":"keep-str","esquema":1,"piezas":[{"rol":"constructor","veta":"toString"}]}') as Record<string, unknown>
    const migrated = migrateDesign(raw) as Record<string, unknown>
    expect(Object.prototype).not.toHaveProperty('polluted')
    expect(Object.hasOwn(migrated, '__proto__')).toBe(false)
    expect(migrated.constructor).toBe('keep-ctor')
    expect(migrated.toString).toBe('keep-str')
    expect((migrated.pieces as Record<string, unknown>[])[0]).toEqual({ role: 'constructor', grain: 'toString' })

    const v2 = {
      format: 2,
      chat: [{ answers: ['f:toString', 'f:constructor', 'f:frente'] }],
      thumbnails: [{ angle: 'toString' }],
    }
    const migratedState = migrateState(v2) as { chat: { answers: string[] }[]; thumbnails: { view: string | null }[] }
    expect(migratedState.chat[0].answers).toEqual(['f:toString', 'f:constructor', 'f:front'])
    expect(migratedState.thumbnails[0].view).toBeNull()
  })

  it('handles cyclic objects while still migrating shared non-cyclic references', () => {
    const shared = { ref: 'mueble.x0' }
    const cyclic: Record<string, unknown> = { a: shared, b: shared }
    cyclic.self = cyclic

    const migrated = migrateDesign(cyclic) as Record<string, unknown>
    expect(migrated.a).toEqual({ ref: 'furniture.x0' })
    expect(migrated.b).toEqual({ ref: 'furniture.x0' })
    expect((migrated.self as Record<string, unknown>).self).toBe(cyclic)
  })

  it('stops recursing cleanly on deeply nested objects', () => {
    let deep: Record<string, unknown> = { ref: 'mueble.x0' }
    for (let i = 0; i < 50; i += 1) deep = { child: deep }

    const migrated = migrateDesign(deep) as Record<string, unknown>
    let cursor: unknown = migrated
    let depth = 0
    while (cursor && typeof cursor === 'object' && 'child' in cursor) {
      cursor = (cursor as Record<string, unknown>).child
      depth += 1
    }
    expect(depth).toBe(50)
    expect(cursor).toEqual({ ref: 'mueble.x0' })
  })

  it('returns non-plain objects like Uint8Array unchanged', () => {
    const bytes = new Uint8Array([1, 2, 3])
    expect(migrateDesign(bytes)).toBe(bytes)
  })
})
