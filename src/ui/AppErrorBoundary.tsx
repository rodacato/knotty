import { Component, type ErrorInfo, type ReactNode } from 'react'
import { designFileName, toDesignFile } from '../domain/session/file'
import { currentDesign, type DesignState } from '../domain/session/state'
import type { DesignFileCodec } from '../ports/DesignFileCodec'
import { redactSecrets, toError } from './errorDetails'
import { downloadDesign } from './files/download'
import { useStore } from './store'

export { redactSecrets, toError }

type DownloadStatus = 'idle' | 'done' | 'failed'
type CopyStatus = 'idle' | 'done' | 'failed'

interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  hasError: boolean
  error: Error | null
  componentStack: string
  downloadStatus: DownloadStatus
  copyStatus: CopyStatus
}

interface RecoverableSession {
  state: DesignState
  files: DesignFileCodec | null
}

const INITIAL_STATE: AppErrorBoundaryState = {
  hasError: false,
  error: null,
  componentStack: '',
  downloadStatus: 'idle',
  copyStatus: 'idle',
}

function appVersion(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'
}

/** Reads the open session without subscribing to React or letting a broken store crash the fallback. */
export function readRecoverableSession(): RecoverableSession | null {
  try {
    const { state, services } = useStore.getState()
    if (!state) return null
    return { state, files: services?.files ?? null }
  } catch {
    return null
  }
}

/** Builds an uncompressed `.knotty` JSON envelope that `gzip.ts` and `readDesignFile` decode directly. */
export function buildEmergencyDesignJson(state: DesignState, version = appVersion(), now = new Date().toISOString()): string {
  return JSON.stringify(toDesignFile(state, version, now))
}

function triggerPlainJsonDownload(json: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/octet-stream' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Downloads the open design via the normal gzip codec, falling back to plain `.knotty` JSON if needed. */
export async function exportEmergencyDesign(session: RecoverableSession | null = readRecoverableSession()): Promise<boolean> {
  if (!session) return false
  if (session.files) {
    try {
      await downloadDesign(session.files, session.state)
      return true
    } catch {
      // Fall back to plain JSON when the gzip codec is unavailable or fails.
    }
  }
  try {
    const json = buildEmergencyDesignJson(session.state)
    const filename = designFileName(currentDesign(session.state).name)
    triggerPlainJsonDownload(json, filename)
    return true
  } catch {
    return false
  }
}

/** Formats the error header, JS stack, and React component stack for diagnostics and clipboard copy. */
export function formatErrorDetails(error: unknown, componentStack: string): string {
  const safeError = toError(error)
  const header = `${safeError.name || 'Error'}: ${safeError.message || 'Sin detalle'}`
  const parts: string[] = []
  if (safeError.stack) {
    parts.push(safeError.stack.includes(header) ? safeError.stack : `${header}\n${safeError.stack}`)
  } else {
    parts.push(header)
  }
  if (typeof componentStack === 'string' && componentStack.trim()) {
    parts.push(`Component stack:\n${componentStack.trim()}`)
  }
  return redactSecrets(parts.join('\n\n'))
}

/** Top-level crash safety net: renders with zero fragile UI dependencies and offers emergency `.knotty` export. */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = INITIAL_STATE
  private attempt = 0
  private downloading = false

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return { ...INITIAL_STATE, hasError: true, error: toError(error) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AppErrorBoundary] Unhandled render error:', error, info.componentStack)
    if (info.componentStack) {
      this.setState({ componentStack: info.componentStack })
    }
  }

  componentWillUnmount() {
    this.attempt += 1
  }

  private handleReload = () => {
    window.location.reload()
  }

  private handleRetry = () => {
    this.attempt += 1
    this.downloading = false
    this.setState(INITIAL_STATE)
  }

  private handleDownload = () => {
    if (this.downloading) return
    this.downloading = true
    const currentAttempt = this.attempt
    void exportEmergencyDesign().then(
      (ok) => {
        this.downloading = false
        if (this.attempt === currentAttempt) {
          this.setState({ downloadStatus: ok ? 'done' : 'failed' })
        }
      },
      () => {
        this.downloading = false
        if (this.attempt === currentAttempt) {
          this.setState({ downloadStatus: 'failed' })
        }
      },
    )
  }

  private handleCopyDetails = () => {
    const { hasError, error, componentStack } = this.state
    if (!hasError || !error) return
    const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
    if (!clipboard?.writeText) {
      this.setState({ copyStatus: 'failed' })
      return
    }
    const currentAttempt = this.attempt
    void clipboard
      .writeText(formatErrorDetails(error, componentStack))
      .then(() => {
        if (this.attempt === currentAttempt) this.setState({ copyStatus: 'done' })
      })
      .catch(() => {
        if (this.attempt === currentAttempt) this.setState({ copyStatus: 'failed' })
      })
  }

  render() {
    const { hasError, error, componentStack, downloadStatus, copyStatus } = this.state
    if (!hasError) return this.props.children

    const hasDesign = readRecoverableSession() !== null
    const details = formatErrorDetails(error, componentStack)

    return (
      <main className="grid min-h-dvh place-items-center bg-bone p-4 text-graphite sm:p-6">
        <section aria-labelledby="app-error-title" className="w-full max-w-xl border-2 border-graphite bg-bone">
          <header className="ink-band px-5 py-4">
            <p className="font-mono text-xs tracking-[0.14em] text-graphite-2 uppercase">Knotty</p>
            <h1 id="app-error-title" className="mt-1 font-display text-2xl leading-tight font-semibold uppercase sm:text-3xl">
              Algo falló en esta pantalla
            </h1>
          </header>
          <div className="flex flex-col gap-4 p-5">
            <div role="alert" className="flex flex-col gap-2 text-sm leading-relaxed text-graphite sm:text-base">
              <p>Ocurrió un error inesperado al mostrar esta vista. Tu diseño se guarda automáticamente en este navegador.</p>
              <p className="text-graphite-2">
                {hasDesign
                  ? 'Puedes recargar la página para volver a intentarlo, intentar seguir aquí mismo o descargar una copia de respaldo de tu diseño.'
                  : 'Puedes recargar la página para volver a intentarlo o intentar seguir aquí mismo.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 border-t-2 border-graphite pt-4">
              <button
                type="button"
                className="btn inline-flex min-h-11 items-center justify-center bg-action px-5 font-display text-lg font-semibold text-on-action uppercase transition hover:brightness-110 active:scale-[0.97]"
                onClick={this.handleReload}
              >
                Recargar
              </button>
              <button
                type="button"
                className="btn inline-flex min-h-11 items-center justify-center border-2 border-graphite bg-bone px-4 font-display text-base font-semibold text-graphite uppercase transition hover:bg-kraft active:scale-[0.97]"
                onClick={this.handleRetry}
              >
                Intentar seguir
              </button>
              {hasDesign && (
                <button
                  type="button"
                  className="btn inline-flex min-h-11 items-center justify-center border-2 border-graphite bg-bone px-4 font-display text-base font-semibold text-graphite uppercase transition hover:bg-kraft active:scale-[0.97]"
                  onClick={this.handleDownload}
                >
                  Descargar mi diseño (.knotty)
                </button>
              )}
            </div>
            {downloadStatus === 'done' && (
              <p role="status" className="font-mono text-xs text-graphite">
                Descargamos una copia de tu diseño (.knotty).
              </p>
            )}
            {downloadStatus === 'failed' && (
              <p role="status" className="font-mono text-xs text-rust">
                No se pudo descargar el archivo. Al recargar, Knotty intentará recuperar tu último avance guardado.
              </p>
            )}
            <details className="border-t border-line pt-3">
              <summary className="cursor-pointer font-mono text-xs font-medium text-graphite-2 uppercase">Detalle técnico</summary>
              <div className="mt-3 flex flex-col gap-2.5">
                <pre className="max-h-48 overflow-auto border border-line bg-kraft/60 p-3 font-mono text-xs whitespace-pre-wrap break-words text-graphite">
                  {details}
                </pre>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center justify-center border-2 border-graphite bg-bone px-3 font-display text-sm font-semibold text-graphite uppercase transition hover:bg-kraft active:scale-[0.97]"
                    onClick={this.handleCopyDetails}
                  >
                    {copyStatus === 'done' ? 'Detalle copiado' : 'Copiar detalle'}
                  </button>
                  {copyStatus === 'failed' && (
                    <span role="status" className="font-mono text-xs text-rust">
                      No se pudo copiar al portapapeles.
                    </span>
                  )}
                </div>
              </div>
            </details>
          </div>
        </section>
      </main>
    )
  }
}
