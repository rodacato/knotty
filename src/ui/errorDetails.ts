// Shared error normalization and secret redaction for error boundaries.

const SECRET_PATTERNS: readonly [RegExp, string][] = [
  [/sk-ant-[A-Za-z0-9_-]+/g, '[REDACTED]'],
  [/sk-[A-Za-z0-9_-]{12,}/g, '[REDACTED]'],
  [/Bearer\s+\S+/gi, 'Bearer [REDACTED]'],
  [/:\/\/[^/\s:@]+:[^/\s@]+@/g, '://[REDACTED]@'],
]

function stringifySafe(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint' || typeof value === 'symbol') {
    return String(value)
  }
  try {
    const json = JSON.stringify(value)
    if (typeof json === 'string') return json
  } catch {
    // Cyclic or throwing toJSON — fall back to String(value).
  }
  try {
    return String(value)
  } catch {
    return 'Unknown error'
  }
}

/** Normalizes any thrown value (including falsy values or malformed Errors) into an Error with safe string fields. */
export function toError(thrown: unknown): Error {
  if (thrown instanceof Error) {
    const rawName: unknown = thrown.name
    const rawMessage: unknown = thrown.message
    const rawStack: unknown = thrown.stack
    if (typeof rawName === 'string' && typeof rawMessage === 'string' && (typeof rawStack === 'string' || rawStack === undefined)) {
      return thrown
    }
    const normalized = new Error(typeof rawMessage === 'string' ? rawMessage : stringifySafe(rawMessage))
    normalized.name = typeof rawName === 'string' && rawName ? rawName : 'Error'
    normalized.stack = typeof rawStack === 'string' ? rawStack : undefined
    return normalized
  }
  if (typeof thrown === 'string') {
    const err = new Error(thrown)
    err.stack = undefined
    return err
  }
  if (typeof thrown === 'object' && thrown !== null) {
    const record = thrown as Record<string, unknown>
    const hasMessage = 'message' in record && record.message !== undefined
    const message = hasMessage ? stringifySafe(record.message) : stringifySafe(thrown)
    const err = new Error(message)
    if ('name' in record && typeof record.name === 'string' && record.name) {
      err.name = record.name
    }
    err.stack = 'stack' in record && typeof record.stack === 'string' ? record.stack : undefined
    return err
  }
  const err = new Error(thrown === null || thrown === undefined ? '' : stringifySafe(thrown))
  err.stack = undefined
  return err
}

/** Masks API keys, bearer tokens, and URL credentials before showing or copying error diagnostics. */
export function redactSecrets(text: string): string {
  let out = text
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement)
  }
  return out
}
