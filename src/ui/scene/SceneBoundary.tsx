import { Component, type ErrorInfo, type ReactNode } from 'react'
import { redactSecrets, toError } from '../errorDetails'

interface SceneBoundaryProps {
  children: ReactNode
  fallback?: ReactNode
}

interface SceneBoundaryState {
  failed: boolean
  error: Error | null
}

/** If the browser cannot draw the 3D (no WebGL, busy GPU, render error), the rest of the studio keeps working. */
export class SceneBoundary extends Component<SceneBoundaryProps, SceneBoundaryState> {
  state: SceneBoundaryState = { failed: false, error: null }

  static getDerivedStateFromError(error: unknown): SceneBoundaryState {
    return { failed: true, error: toError(error) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[SceneBoundary] 3D render failed:', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.fallback) return this.props.fallback
    const detail = this.state.error ? redactSecrets(toError(this.state.error).message).trim() : ''
    return (
      <div role="alert" className="drawing-sheet grid h-full place-items-center p-6 text-center">
        <div className="flex max-w-xs flex-col gap-2">
          <p className="font-medium">No se pudo dibujar el mueble en 3D</p>
          <p className="text-sm text-graphite">Ocurrió un problema al mostrar la vista 3D o tu navegador no tiene WebGL disponible. Puedes seguir editando y revisando tu diseño igual.</p>
          <button
            type="button"
            className="min-h-11 text-sm underline"
            onClick={() => this.setState({ failed: false, error: null })}
          >
            Intentar de nuevo
          </button>
          {detail && (
            <details className="mt-1 border border-line bg-bone/70 px-3 py-2 text-left">
              <summary className="cursor-pointer font-mono text-xs text-graphite-2 uppercase">Detalle técnico</summary>
              <p className="mt-1.5 break-words font-mono text-xs text-graphite-2">{detail}</p>
            </details>
          )}
        </div>
      </div>
    )
  }
}
