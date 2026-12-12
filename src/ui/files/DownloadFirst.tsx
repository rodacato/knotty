import { DownloadSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { useServices } from '../services'
import { useStore } from '../store'
import { Button } from '../system/components'
import { ErrorText } from '../system/Field'
import { downloadDesign, downloadFailure, VERIFY_DOWNLOAD } from './download'

// A browser can refuse a download after the link was clicked. Only the person can confirm replacement.
export function DownloadFirst({ menuRow }: { menuRow?: string }) {
  const { files } = useServices()
  const state = useStore((s) => s.state)
  const [status, setStatus] = useState<'ready' | 'working' | 'requested' | { error: string }>('ready')
  if (!state) return null
  const download = async () => {
    setStatus('working')
    try {
      await downloadDesign(files, state)
      setStatus('requested')
    } catch (error) {
      setStatus({ error: downloadFailure(error) })
    }
  }
  return (
    <>
      <Button variant={menuRow ? 'ghost' : 'secondary'} className={menuRow} disabled={status === 'working'} onClick={() => void download()}>
        {menuRow && <DownloadSimple aria-hidden />} Descargar mi diseño
      </Button>
      {status === 'requested' && <p role="status" className={menuRow ? 'px-3 pb-2 text-sm' : 'order-last basis-full text-base'}>{VERIFY_DOWNLOAD}</p>}
      {typeof status === 'object' && <ErrorText className={menuRow ? 'mx-3 mb-2' : 'order-last basis-full'}>{status.error}</ErrorText>}
    </>
  )
}
