import { lazy, Suspense, useEffect, useState } from 'react'
import { Settings } from './settings/Settings'
import { KeysGate } from './settings/Keys'
import { ConnectExpert } from './connect/ConnectExpert'
import { Analyzing } from './capture/Analyzing'
import { Capture } from './capture/Capture'
import { Home } from './capture/Home'
import { ServicesContext, type Services } from './services'
import { Pencil } from './system/components'
import { Knot } from './system/Brand'
import { DebugKeys } from './debug/DebugKeys'
import { Spotlight } from './spotlight/Spotlight'
import { MyFurniture } from './library/MyFurniture'
import { useStore } from './store'
import { connectNavigation } from './navigation/navigation'

// The 3D is heavy: it loads once there is a piece of furniture to show.
const AdjustBase = lazy(() => import('./capture/AdjustBase').then((m) => ({ default: m.AdjustBase })))
const Studio = lazy(() => import('./studio/Studio').then((m) => ({ default: m.Studio })))
const TakeAway = lazy(() => import('./takeaway/TakeAway').then((m) => ({ default: m.TakeAway })))
const Checkout = lazy(() => import('./studio/Checkout').then((m) => ({ default: m.Checkout })))

const Room = lazy(() => import('./room/Room').then((m) => ({ default: m.Room })))

function RoomLayer() {
  const open = useStore((s) => s.roomOpen)
  return open ? (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-40 bg-bone">
          <Loading />
        </div>
      }
    >
      <Room />
    </Suspense>
  ) : null
}

function Navigation() {
  useEffect(() => connectNavigation(useStore, window), [])
  return null
}

const Loading = () => (
  <div className="grid h-full place-items-center">
    <div className="flex flex-col items-center gap-3 text-select">
      <Knot className="h-12 w-[110px] motion-safe:animate-pulse" />
      <Pencil className="h-6 w-16" />
    </div>
  </div>
)

function Screen() {
  const phase = useStore((s) => s.phase)
  const state = useStore((s) => s.state)
  const adjusting = useStore((s) => s.adjusting)
  const takeAway = useStore((s) => s.takeAway)
  const checkout = useStore((s) => s.checkout)
  if (phase === 'studio' && state && takeAway)
    return (
      <Suspense fallback={<Loading />}>
        <TakeAway state={state} />
      </Suspense>
    )
  if (phase === 'studio' && state && checkout)
    return (
      <Suspense fallback={<Loading />}>
        <Checkout state={state} />
      </Suspense>
    )
  if (phase === 'studio' && state)
    return (
      <Suspense fallback={<Loading />}>
        <Studio state={state} />
      </Suspense>
    )
  if (phase === 'home' && adjusting)
    return (
      <Suspense fallback={<Loading />}>
        <AdjustBase base={adjusting} />
      </Suspense>
    )
  if (phase === 'analyzing') return <Analyzing />
  if (phase === 'capture') return <Capture />
  return <Home />
}

export function App({ compose }: { compose: (options: { isSimulatedChosen: () => boolean }) => Promise<Services> }) {
  const [services, setServices] = useState<Services | null>(null)
  const [error, setError] = useState<string | null>(null)
  const start = useStore((s) => s.start)

  useEffect(() => {
    compose({ isSimulatedChosen: () => useStore.getState().simulatedChosen })
      .then((s) => {
        start(s)
        setServices(s)
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo iniciar.'))
  }, [compose, start])

  if (error) return <p role="alert" className="grid h-full place-items-center p-6 font-medium text-graphite">{error}</p>
  if (!services) return <Loading />
  return (
    <ServicesContext.Provider value={services}>
      <Navigation />
      <Screen />
      <RoomLayer />
      <DebugKeys />
      <Spotlight />
      <MyFurniture />
      <Settings />
      <ConnectExpert />
      <KeysGate />
    </ServicesContext.Provider>
  )
}
