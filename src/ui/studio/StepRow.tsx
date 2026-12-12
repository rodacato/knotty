import { CaretDown, CaretUp } from '@phosphor-icons/react'
import type { Ref } from 'react'

// The open step uses the same ink fill as the desktop strip.
export function StepRow({ number, name, summary, active, onToggle, ref }: { number: number; name: string; summary?: string; active: boolean; onToggle: () => void; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={ref}
      type="button"
      aria-expanded={active}
      onClick={onToggle}
      title={!active && summary ? `${name} · ${summary}` : undefined}
      className={`grid min-h-14 w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-4 ${active ? 'bg-graphite text-bone focus-visible:outline-bone' : 'hover:bg-kraft focus-visible:outline-focus'}`}
    >
      <span className="numerals grid size-7 place-items-center font-semibold">{number}</span>
      <span className="min-w-0 break-words">
        <span className={`font-display uppercase ${active ? 'font-semibold' : 'font-medium'}`}>{name}</span>
        {!active && summary && <span className="block text-sm leading-snug text-graphite-2">{summary}</span>}
      </span>
      {active ? <CaretUp aria-hidden /> : <CaretDown className="text-graphite-2" aria-hidden />}
    </button>
  )
}
