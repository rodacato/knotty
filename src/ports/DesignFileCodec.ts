import type { DesignFileResult } from '../domain/session/file'
import type { DesignState } from '../domain/session/state'

const MEBIBYTE = 1024 * 1024
export const DESIGN_FILE_LIMITS = { fileBytes: 16 * MEBIBYTE, inflatedBytes: 32 * MEBIBYTE }

export class DesignFileTooLarge extends Error {
  constructor() {
    super('The design exceeds the import size limit.')
  }
}

export interface DesignFileCodec {
  encode(state: DesignState): Promise<Uint8Array<ArrayBuffer>>
  /** Never throws: whatever cannot be read comes back as a rejection. */
  decode(file: Blob): Promise<DesignFileResult>
}
