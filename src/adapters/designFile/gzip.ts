import { readDesignFile, toDesignFile, type DesignFileResult } from '../../domain/session/file'
import { DESIGN_FILE_LIMITS, DesignFileTooLarge, type DesignFileCodec } from '../../ports/DesignFileCodec'

const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1f && bytes[1] === 0x8b

async function gzip(file: Blob): Promise<Uint8Array<ArrayBuffer>> {
  const stream = file.stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Null when it grows past `limit`; a small file must not expand without bound. */
async function gunzip(bytes: Uint8Array<ArrayBuffer>, limit: number): Promise<Uint8Array | null> {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    chunks.push(value)
  }
  const inflated = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    inflated.set(chunk, offset)
    offset += chunk.length
  }
  return inflated
}

export function createGzipDesignFileCodec(app: string, now: () => Date = () => new Date(), limits = DESIGN_FILE_LIMITS): DesignFileCodec {
  return {
    async encode(state) {
      const json = new Blob([JSON.stringify(toDesignFile(state, app, now().toISOString()))])
      if (json.size > limits.inflatedBytes) throw new DesignFileTooLarge()
      const bytes = await gzip(json)
      if (bytes.byteLength > limits.fileBytes) throw new DesignFileTooLarge()
      return bytes
    },
    async decode(file): Promise<DesignFileResult> {
      if (file.size > limits.fileBytes) return { ok: false, reason: 'too-large' }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const plain = isGzip(bytes) ? await gunzip(bytes, limits.inflatedBytes) : bytes
        if (!plain) return { ok: false, reason: 'too-large' }
        return readDesignFile(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain)))
      } catch {
        return { ok: false, reason: 'not-knotty' }
      }
    },
  }
}
