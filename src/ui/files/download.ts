import { designFileName } from '../../domain/session/file'
import { currentDesign, type DesignState } from '../../domain/session/state'
import { DesignFileTooLarge, type DesignFileCodec } from '../../ports/DesignFileCodec'

export const VERIFY_DOWNLOAD = 'Verifica que se guardó el archivo .knotty antes de continuar.'

export function downloadFailure(error: unknown) {
  return error instanceof DesignFileTooLarge
    ? 'El diseño supera el tamaño que Knotty puede abrir. No se descargó ningún archivo.'
    : 'No se pudo descargar el diseño. Inténtalo de nuevo.'
}

/** Triggers a browser download for the given payload and filename. */
export function saveAs(content: BlobPart, name: string): void {
  // A generic type: with a gzip one some browsers add `.gz` to the name.
  const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }))
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Hands a design to the person as a `.knotty` file. */
export async function downloadDesign(files: DesignFileCodec, state: DesignState): Promise<void> {
  saveAs(await files.encode(state), designFileName(currentDesign(state).name))
}
