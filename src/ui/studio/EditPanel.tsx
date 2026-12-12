import { CaretRight, X } from '@phosphor-icons/react'
import { useEffect, useState, type ReactNode } from 'react'
import type { Geometry } from '../../domain/design/resolve'
import type { CabinetPlan } from '../../domain/furniture/modules/cabinet'
import { moduleOf, type FurniturePlan } from '../../domain/furniture/modules/plan'
import { partName } from '../../domain/furniture/modules/parts'
import { currentDesign, type DesignState } from '../../domain/session/state'
import { Button, IconButton } from '../system/components'
import { ErrorText } from '../system/Field'
import { draftOf, useStore, type EditSide } from '../store'
import { CellSheet } from './CellSheet'
import { DraftBar } from './DraftBar'
import { OutsideList } from './OutsideList'
import { PartsList } from './PartsList'

// The panel while the furniture is edited from one side (UI-74): its parts, the chosen one, what is not applied yet, and the way out.

const TITLE: Record<EditSide, string> = { outside: 'Editar por fuera', inside: 'Editar por dentro' }
const ROOT: Record<EditSide, string> = { outside: 'Por fuera', inside: 'Por dentro' }

/** Where the person is, each step a way one level up; the last one is where they are. */
function Breadcrumbs({ steps }: { steps: { label: string; up?: () => void }[] }) {
  return (
    <nav aria-label="Dónde estás" className="min-w-0 flex-1">
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1 font-display text-base font-semibold uppercase">
        {steps.map((step, i) => (
          <li key={i} className="flex min-w-0 items-center gap-1">
            {i > 0 && <CaretRight className="shrink-0 text-graphite-2" aria-hidden />}
            {step.up ? (
              <button type="button" onClick={step.up} className="relative min-h-11 truncate px-1 text-graphite-2 underline-offset-2 before:absolute before:-inset-y-1 before:content-[''] hover:text-graphite hover:underline">
                {step.label}
              </button>
            ) : (
              <span aria-current="page" className="truncate px-1 font-medium">
                {step.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** `strip`: the steps are on the strip above the stage (UI-93), so the panel shows only the open step, and the way out is in the header. */
export function EditPanel({ state, side, plan, applied, geo, pieceSheet, mobile, strip = false }: { state: DesignState; side: EditSide; plan: FurniturePlan | null; applied: FurniturePlan | null; geo: Geometry | null; pieceSheet: ReactNode; mobile: boolean; strip?: boolean }) {
  const edit = useStore((s) => s.edit)
  const apply = useStore((s) => s.applyPlanDraft)
  const draft = useStore(draftOf)
  const discard = useStore((s) => s.discardPlanDraft)
  const cell = useStore((s) => s.cell)
  const part = useStore((s) => s.part)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const selectPart = useStore((s) => s.selectPart)
  const selectCell = useStore((s) => s.selectCell)
  const asking = useStore((s) => s.leaving)
  const leave = useStore((s) => s.leave)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const spec = part && plan ? moduleOf(plan).parts.list.find((p) => p.id === part.id) : undefined
  const piece = pieceSheet && selection ? currentDesign(state).pieces.find((p) => p.id === selection) : undefined
  const toRoot = () => {
    select(null)
    selectPart(null)
    selectCell(null)
  }
  const steps = [
    { label: ROOT[side], up: spec || cell || piece ? toRoot : undefined },
    ...(spec && plan ? [{ label: partName(spec, plan), up: piece || cell ? () => (select(null), selectCell(null)) : undefined }] : []),
    ...(side === 'inside' && cell ? [{ label: 'Hueco elegido' }] : []),
    ...(piece ? [{ label: piece.name }] : []),
  ]

  const body = (() => {
    if (pieceSheet) return pieceSheet
    if (side === 'inside' && cell && plan?.kind === 'cabinet' && geo) return <CellSheet plan={plan as CabinetPlan} path={cell} geo={geo} />
    // An open part shows inside its step in the list (UI-92), so the list stays visible.
    if (side === 'outside') return <OutsideList state={state} geo={geo} strip={strip} />
    return plan ? <PartsList state={state} plan={plan} side="inside" /> : null
  })()

  return (
    <section className="flex h-full min-h-0 flex-col bg-bone/60" aria-label={TITLE[side]}>
      <h2 className="sr-only">{TITLE[side]}</h2>
      {/* On the strip the open step is named in the panel and the way out is in the header; the trail only comes back for a piece. */}
      {(!strip || piece) && (
        <div className="flex min-h-11 items-center gap-2 border-b-2 border-graphite pl-3 md:pr-4">
          <Breadcrumbs steps={steps} />
          {mobile ? (
            <Button variant="action" className="shrink-0 px-3 text-base" onClick={() => leave()}>
              Terminar de editar
            </Button>
          ) : !strip && (
            <IconButton onClick={() => leave()} aria-label="Salir de editar" title="Salir (Esc)">
              <X />
            </IconButton>
          )}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
      {asking ? (
        <div className="flex flex-col gap-3 border-t border-line bg-paper p-4" role="alertdialog" aria-label="Cambios sin aplicar">
          <p className="text-sm font-medium">Tienes cambios sin aplicar</p>
          {error && <ErrorText>{error}</ErrorText>}
          {draft?.notes.map((note) => (
            <p key={note} className="text-xs text-graphite-2">
              {note}
            </p>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => {
                const r = apply()
                if (!r.ok) return setError(r.message)
                edit(null)
              }}
            >
              Aplicar y salir
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                discard()
                edit(null)
              }}
            >
              Descartar
            </Button>
            <Button variant="ghost" onClick={() => leave(false)}>
              Seguir editando
            </Button>
          </div>
        </div>
      ) : (
        applied && (
          <div className="border-t border-line p-3 empty:hidden">
            <DraftBar applied={applied} />
          </div>
        )
      )}
    </section>
  )
}
