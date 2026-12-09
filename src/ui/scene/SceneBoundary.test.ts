import { createElement as h, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SceneBoundary } from './SceneBoundary'

function makeBoundary(props: { children?: ReactElement; fallback?: ReactElement } = {}, error?: unknown, hasError = error !== undefined) {
  const boundary = new SceneBoundary({ children: props.children ?? h('div', null, 'scene-ok'), fallback: props.fallback })
  if (hasError) {
    boundary.state = SceneBoundary.getDerivedStateFromError(error)
  }
  return boundary
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('SceneBoundary', () => {
  it('captures the thrown error in getDerivedStateFromError', () => {
    const error = new Error('Context lost')
    expect(SceneBoundary.getDerivedStateFromError(error)).toEqual({ failed: true, error })
  })

  it('logs the error and component stack in componentDidCatch even with a custom fallback', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('Shader compilation failed')
    const boundary = makeBoundary({ fallback: h('div', null, 'custom fallback') })

    boundary.componentDidCatch(error, { componentStack: '\n    at RoomScene' })

    expect(spy).toHaveBeenCalledWith('[SceneBoundary] 3D render failed:', error, '\n    at RoomScene')
  })

  it('renders children when no error has occurred', () => {
    const html = renderToStaticMarkup(h(SceneBoundary, null, h('span', null, 'mueble-3d')))
    expect(html).toContain('mueble-3d')
  })

  it('renders the custom fallback prop when provided', () => {
    const boundary = makeBoundary({ fallback: h('p', null, 'Usar el plano 2D') }, new Error('WebGL error'))
    const html = renderToStaticMarkup(boundary.render() as ReactElement)
    expect(html).toContain('Usar el plano 2D')
    expect(html).not.toContain('No se pudo dibujar el mueble en 3D')
  })

  it('renders default fallback with diagnostic details when error message is non-empty', () => {
    const boundary = makeBoundary({}, new Error('WebGL context lost'))
    const html = renderToStaticMarkup(boundary.render() as ReactElement)

    expect(html).toContain('drawing-sheet')
    expect(html).toContain('No se pudo dibujar el mueble en 3D')
    expect(html).toContain('Intentar de nuevo')
    expect(html).toContain('Detalle técnico')
    expect(html).toContain('WebGL context lost')
    expect(html).not.toContain('Tu navegador no tiene WebGL disponible.')
  })

  it('omits the technical details block when the error message is empty', () => {
    const boundary = makeBoundary({}, new Error(''))
    const html = renderToStaticMarkup(boundary.render() as ReactElement)

    expect(html).toContain('No se pudo dibujar el mueble en 3D')
    expect(html).not.toContain('Detalle técnico')
  })

  it('resets failed and error state when retry is triggered', () => {
    const boundary = makeBoundary({}, new Error('GPU busy'))
    const setState = vi.fn<(next: unknown) => void>()
    boundary.setState = setState as unknown as SceneBoundary['setState']

    const tree = boundary.render() as ReactElement<{ children: ReactElement<{ children: ReactElement[] }> }>
    const innerChildren = tree.props.children.props.children
    const retryButton = innerChildren.find((child) => child && child.type === 'button') as ReactElement<{ onClick: () => void }>
    retryButton.props.onClick()

    expect(setState).toHaveBeenCalledWith({ failed: false, error: null })
  })

  it('handles falsy, non-Error, and malformed Error throws safely', () => {
    for (const thrown of [null, undefined, '', 0, 'WebGL failed']) {
      const boundary = makeBoundary({}, thrown, true)
      const html = renderToStaticMarkup(boundary.render() as ReactElement)
      expect(html).toContain('No se pudo dibujar el mueble en 3D')
    }

    const malformed = new Error('x')
    Object.defineProperty(malformed, 'message', { value: 999 })
    Object.defineProperty(malformed, 'stack', { value: false })
    const boundary = makeBoundary({}, malformed, true)
    const html = renderToStaticMarkup(boundary.render() as ReactElement)
    expect(html).toContain('Detalle técnico')
    expect(html).toContain('999')
  })

  it('redacts secrets in technical details', () => {
    const fakeAnthropicKey = ['sk', 'ant', 'secret123456'].join('-')
    const boundary = makeBoundary(
      {},
      new Error(`Failed with ${fakeAnthropicKey}, Bearer my_secret_tok and https://u:p@host.test/x`),
      true,
    )
    const html = renderToStaticMarkup(boundary.render() as ReactElement)
    expect(html).toContain('Detalle técnico')
    expect(html).not.toContain(fakeAnthropicKey)
    expect(html).not.toContain('my_secret_tok')
    expect(html).not.toContain('u:p@')
    expect(html).toContain('[REDACTED]')
  })
})
