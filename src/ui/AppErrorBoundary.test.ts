import { createElement as h, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGzipDesignFileCodec } from '../adapters/designFile/gzip'
import { exampleBookcase } from '../domain/furniture/fixtures/bookcase'
import { readDesignFile } from '../domain/session/file'
import { currentDesign, type DesignState } from '../domain/session/state'
import { DESIGN_FILE_LIMITS, type DesignFileCodec } from '../ports/DesignFileCodec'
import { AppErrorBoundary, buildEmergencyDesignJson, exportEmergencyDesign, formatErrorDetails, redactSecrets, toError } from './AppErrorBoundary'
import { useStore } from './store'
import { testServices } from './store/services.test-util'

const initialStore = useStore.getState()

function sampleDesignState(): DesignState {
  return testServices().services.useCases.openExample({ name: exampleBookcase.name, design: exampleBookcase })
}

function renderFallback(error: unknown, componentStack = ''): string {
  const boundary = new AppErrorBoundary({ children: h('div', null, 'ok') })
  boundary.state = {
    ...AppErrorBoundary.getDerivedStateFromError(error),
    componentStack,
  }
  return renderToStaticMarkup(boundary.render() as ReactElement)
}

function stubDownloadDom() {
  let downloadedBlob: Blob | null = null
  const createObjectURL = vi.fn<(blob: Blob) => string>((blob) => {
    downloadedBlob = blob
    return 'blob:emergency-knotty'
  })
  const revokeObjectURL = vi.fn<(url: string) => void>()
  const click = vi.fn<() => void>()
  const anchor = { href: '', download: '', click }
  vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
  vi.stubGlobal('document', { createElement: vi.fn<() => typeof anchor>(() => anchor) })
  return {
    anchor,
    createObjectURL,
    revokeObjectURL,
    click,
    blob: () => downloadedBlob,
  }
}

beforeEach(() => {
  useStore.setState(initialStore, true)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('AppErrorBoundary', () => {
  it('captures the thrown error in getDerivedStateFromError', () => {
    const error = new TypeError('Cannot read properties of undefined')
    const state = AppErrorBoundary.getDerivedStateFromError(error)
    expect(state).toEqual({
      hasError: true,
      error,
      componentStack: '',
      downloadStatus: 'idle',
      copyStatus: 'idle',
    })
  })

  it('normalizes falsy, non-Error, and malformed Error throws without crashing fallback rendering', () => {
    for (const thrown of [null, undefined, '', 0, 'plain failure', { code: 500 }]) {
      const state = AppErrorBoundary.getDerivedStateFromError(thrown)
      expect(state.hasError).toBe(true)
      expect(state.error).toBeInstanceOf(Error)
      const html = renderFallback(thrown)
      expect(html).toContain('Algo falló en esta pantalla')
    }

    const malformed = new Error('original')
    Object.defineProperty(malformed, 'message', { value: 12345 })
    Object.defineProperty(malformed, 'stack', { value: { unexpected: true } })
    const normalized = toError(malformed)
    expect(normalized.message).toBe('12345')
    expect(normalized.stack).toBeUndefined()
    expect(formatErrorDetails(malformed, '')).toContain('12345')
  })

  it('logs the error and component stack in componentDidCatch and saves componentStack', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const boundary = new AppErrorBoundary({ children: h('div', null, 'ok') })
    const setState = vi.fn<(next: unknown) => void>()
    boundary.setState = setState as unknown as AppErrorBoundary['setState']
    const error = new Error('Boom during render')

    boundary.componentDidCatch(error, { componentStack: '\n    at Studio\n    at App' })

    expect(spy).toHaveBeenCalledWith('[AppErrorBoundary] Unhandled render error:', error, '\n    at Studio\n    at App')
    expect(setState).toHaveBeenCalledWith({ componentStack: '\n    at Studio\n    at App' })
  })

  it('renders children normally when no error occurred', () => {
    const html = renderToStaticMarkup(h(AppErrorBoundary, null, h('div', null, 'app-content')))
    expect(html).toContain('app-content')
  })

  it('renders the cutting-sheet fallback without the download button when no design is open', () => {
    const error = new Error('Unexpected crash')
    const html = renderFallback(error, '\n    at Screen')

    expect(html).toContain('ink-band')
    expect(html).toContain('Knotty')
    expect(html).toContain('Algo falló en esta pantalla')
    expect(html).toContain('role="alert"')
    expect(html).toContain('bg-action')
    expect(html).toContain('Recargar')
    expect(html).toContain('Intentar seguir')
    expect(html).toContain('Detalle técnico')
    expect(html).toContain('Unexpected crash')
    expect(html).toContain('at Screen')
    expect(html).toContain('Copiar detalle')
    expect(html).not.toContain('Descargar mi diseño (.knotty)')
  })

  it('shows the emergency download button when a design is open in the store', () => {
    useStore.setState({ state: sampleDesignState() })
    const html = renderFallback(new Error('Crash with open design'))

    expect(html).toContain('Descargar mi diseño (.knotty)')
  })

  it('renders safely without the download button if reading the store throws', () => {
    vi.spyOn(useStore, 'getState').mockImplementation(() => {
      throw new Error('Store corrupted')
    })

    const html = renderFallback(new Error('Primary crash'))

    expect(html).toContain('Algo falló en esta pantalla')
    expect(html).not.toContain('Descargar mi diseño (.knotty)')
  })

  it('guards concurrent downloads and ignores stale async completions after retry', async () => {
    const state = sampleDesignState()
    let resolveEncode!: (bytes: Uint8Array<ArrayBuffer>) => void
    const encode = vi.fn<DesignFileCodec['encode']>(
      () =>
        new Promise<Uint8Array<ArrayBuffer>>((resolve) => {
          resolveEncode = resolve
        }),
    )
    const decode = vi.fn<DesignFileCodec['decode']>()
    const dom = stubDownloadDom()
    const { services } = testServices()
    useStore.setState({ state, services: { ...services, files: { encode, decode } } })

    const boundary = new AppErrorBoundary({ children: h('div', null, 'ok') })
    boundary.state = AppErrorBoundary.getDerivedStateFromError(new Error('Crash'))
    const setState = vi.fn<(next: unknown) => void>()
    boundary.setState = setState as unknown as AppErrorBoundary['setState']

    // Invoke private handlers through the rendered button props.
    const tree = boundary.render() as ReactElement<{ children: ReactElement<{ children: ReactElement[] }> }>
    const body = tree.props.children.props.children[1] as ReactElement<{ children: ReactElement[] }>
    const buttonRow = body.props.children[1] as ReactElement<{ children: ReactElement<{ onClick: () => void }>[] }>
    const retryBtn = buttonRow.props.children[1]
    const downloadBtn = buttonRow.props.children[2]

    // Double-click download: second click is ignored while first is in flight.
    downloadBtn.props.onClick()
    downloadBtn.props.onClick()
    expect(encode).toHaveBeenCalledTimes(1)

    // Retry while download is still in flight: late completion must not update state.
    retryBtn.props.onClick()
    expect(setState).toHaveBeenCalledTimes(1)
    resolveEncode(new Uint8Array([1, 2, 3]))
    await Promise.resolve()
    await Promise.resolve()
    expect(dom.click).toHaveBeenCalledTimes(1)
    expect(setState).toHaveBeenCalledTimes(1)
  })
})

describe('emergency .knotty export', () => {
  it('produces plain JSON that readDesignFile and gzip codec both decode cleanly', async () => {
    const state = sampleDesignState()
    const json = buildEmergencyDesignJson(state, '0.3.0', '2026-12-09T17:00:00.000Z')

    const parsed = readDesignFile(JSON.parse(json))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error('Expected readDesignFile to accept emergency JSON')
    expect(currentDesign(parsed.state).name).toBe(currentDesign(state).name)
    expect(parsed.state.current).toBe(state.current)

    const codec = createGzipDesignFileCodec('0.3.0')
    const decoded = await codec.decode(new File([json], 'librero.knotty', { type: 'application/octet-stream' }))
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) throw new Error('Expected gzip codec to decode plain emergency JSON')
    expect(currentDesign(decoded.state).name).toBe(currentDesign(state).name)
  })

  it('returns false when no design is open', async () => {
    expect(await exportEmergencyDesign(null)).toBe(false)
  })

  it('uses the normal design file codec when available', async () => {
    const state = sampleDesignState()
    const dom = stubDownloadDom()
    const encode = vi.fn<DesignFileCodec['encode']>(() => Promise.resolve(new Uint8Array([1, 2, 3])))
    const decode = vi.fn<DesignFileCodec['decode']>()

    const ok = await exportEmergencyDesign({ state, files: { encode, decode } })

    expect(ok).toBe(true)
    expect(encode).toHaveBeenCalledWith(state)
    expect(dom.click).toHaveBeenCalledTimes(1)
    expect(dom.revokeObjectURL).toHaveBeenCalledWith('blob:emergency-knotty')
  })

  it('does not offer an unreadable plain backup after a size rejection or with no codec', async () => {
    const dom = stubDownloadDom()
    const state = sampleDesignState()
    const files = createGzipDesignFileCodec('test', undefined, { fileBytes: 100, inflatedBytes: 200 })
    expect(await exportEmergencyDesign({ state, files })).toBe(false)
    state.thumbnails = [{ view: 'front', dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(DESIGN_FILE_LIMITS.fileBytes) }]
    expect(await exportEmergencyDesign({ state, files: null })).toBe(false)
    expect(dom.click).not.toHaveBeenCalled()
  })

  it('falls back to plain JSON download when the gzip codec fails', async () => {
    const state = sampleDesignState()
    const dom = stubDownloadDom()
    const failingCodec: DesignFileCodec = {
      encode: vi.fn<DesignFileCodec['encode']>(() => Promise.reject(new Error('CompressionStream failed'))),
      decode: vi.fn<DesignFileCodec['decode']>(),
    }

    const ok = await exportEmergencyDesign({ state, files: failingCodec })

    expect(ok).toBe(true)
    expect(failingCodec.encode).toHaveBeenCalledWith(state)
    expect(dom.createObjectURL).toHaveBeenCalledTimes(1)
    expect(dom.anchor.href).toBe('blob:emergency-knotty')
    expect(dom.anchor.download).toMatch(/\.knotty$/)
    expect(dom.click).toHaveBeenCalledTimes(1)
    expect(dom.revokeObjectURL).toHaveBeenCalledWith('blob:emergency-knotty')

    const blob = dom.blob()
    expect(blob).not.toBeNull()
    if (!blob) throw new Error('Expected Blob to be passed to URL.createObjectURL')
    const parsed = readDesignFile(JSON.parse(await blob.text()))
    expect(parsed.ok).toBe(true)
  })

  it('falls back to plain JSON download when services.files is unavailable', async () => {
    const state = sampleDesignState()
    const dom = stubDownloadDom()

    const ok = await exportEmergencyDesign({ state, files: null })

    expect(ok).toBe(true)
    expect(dom.anchor.download).toMatch(/\.knotty$/)
    expect(dom.click).toHaveBeenCalledTimes(1)
    expect(dom.revokeObjectURL).toHaveBeenCalledWith('blob:emergency-knotty')
  })
})

describe('formatErrorDetails', () => {
  it('includes error name, message, stack, and component stack without duplicating the header', () => {
    const error = new TypeError('Broken state')
    error.stack = 'TypeError: Broken state\n    at render (app.ts:10:2)'
    const details = formatErrorDetails(error, '\n    at Studio\n    at App')

    expect(details).toContain('TypeError: Broken state')
    expect(details.match(/TypeError: Broken state/g)).toHaveLength(1)
    expect(details).toContain('at render (app.ts:10:2)')
    expect(details).toContain('Component stack:\nat Studio\n    at App')
  })

  it('redacts API keys, bearer tokens, and URL credentials from diagnostics', () => {
    const fakeAnthropicKey = ['sk', 'ant', 'api03', 'SecretKey_999'].join('-')
    const fakeOpenAiKey = ['sk', 'proj', '1234567890abcdef'].join('-')
    const raw = `Failed calling https://user:supersecret@api.example.com/v1 with ${fakeAnthropicKey}, ${fakeOpenAiKey} and Authorization: Bearer tok_secret_abc`
    const redacted = redactSecrets(raw)
    expect(redacted).not.toContain('supersecret')
    expect(redacted).not.toContain(fakeAnthropicKey)
    expect(redacted).not.toContain(fakeOpenAiKey)
    expect(redacted).not.toContain('tok_secret_abc')
    expect(redacted).toContain('https://[REDACTED]@api.example.com/v1')
    expect(redacted).toContain('Bearer [REDACTED]')

    const err = new Error(raw)
    const details = formatErrorDetails(err, '')
    expect(details).not.toContain('supersecret')
    expect(details).not.toContain(fakeAnthropicKey)
    expect(details).not.toContain(fakeOpenAiKey)
    expect(details).not.toContain('tok_secret_abc')
  })
})
