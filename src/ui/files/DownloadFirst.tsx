import { useState } from 'react'
import { useServices } from '../services'
import { useStore } from '../store'
import { Button } from '../system/components'
import { ErrorText } from '../system/Field'
import { downloadDesign } from './download'

// A browser can refuse a download after the link was clicked. Only the person can confirm replacement.
export function DownloadFirst() {
  const { files } = useServices()
  const state = useStore((s) => s.state)
  const [status, setStatus] = useState<'ready' | 'working' | 'requested' | 'failed'>('ready')
  if (!state) return null
  const download = async () => {
    setStatus('working')
    try {
      await downloadDesign(files, state)
      setStatus('requested')
    } catch {
      setStatus('failed')
    }
  }
  return (
    <>
      <Button variant="secondary" disabled={status === 'working'} onClick={() => void download()}>
        Descargar mi diseño
      </Button>
      {status === 'requested' && <p role="status" className="order-last basis-full text-base">Verifica que se guardó el archivo .knotty antes de continuar.</p>}
      {status === 'failed' && <ErrorText className="order-last basis-full">No se pudo descargar. Conserva tu diseño e inténtalo de nuevo.</ErrorText>}
    </>
  )
}
