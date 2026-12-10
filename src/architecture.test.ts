import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// The boundaries of the hexagonal architecture, checked by reading each file's imports.

const SRC = join(import.meta.dirname)

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx?$/.test(name) && !/\.test(-util)?\.tsx?$/.test(name) ? [path] : []
  })
}

function imports(path: string) {
  return scanCode(readFileSync(path, 'utf8')).imports
}

const layer = (path: string) => relative(SRC, path).split('/')[0]

/** What each layer may import, besides itself. */
const ALLOWED: Record<string, { layers: string[]; packages: RegExp }> = {
  domain: { layers: [], packages: /^zod$/ },
  application: { layers: ['domain', 'ports'], packages: /^zod$/ },
  ports: { layers: ['domain'], packages: /^zod$/ },
  adapters: { layers: ['domain', 'ports'], packages: /./ },
  ui: { layers: ['domain', 'application', 'ports'], packages: /./ },
}

const REGEX_PREV_KEYWORDS = new Set(['return', 'case', 'throw', 'in', 'of', 'typeof', 'void', 'delete', 'yield', 'await', 'new', 'else', 'do'])
const REGEX_PREV_PUNCT = new Set(['', '(', '[', '{', ',', ';', ':', '=', '!', '?', '&', '|', '+', '-', '*', '%', '^', '~', '<', '>'])
const IMPORT_EXPORT_END = new Set([';', '=', '<', '>', ')', 'function', 'class', 'const', 'let', 'var', 'interface', 'enum', 'return'])

/** Scans code in one pass: strips comments, strings, regexes, and static template text (preserving `${...}`), and extracts static, re-export, side-effect, and dynamic import specifiers. */
function scanCode(code: string): { stripped: string; imports: string[] } {
  let out = ''
  let i = 0
  let lastToken = ''
  let prevToken = ''
  let prevPrevToken = ''
  let inImportExport = false
  const foundImports: string[] = []
  const templateBraces: number[] = []
  const pushToken = (tok: string) => {
    prevPrevToken = prevToken
    prevToken = lastToken
    lastToken = tok
  }
  const skipTemplateChunk = () => {
    out += ' '
    while (i < code.length) {
      if (code[i] === '\\') { i += 2; continue }
      if (code[i] === '`') { i++; pushToken('`'); return }
      if (code[i] === '$' && code[i + 1] === '{') { i += 2; templateBraces.push(0); pushToken('{'); return }
      i++
    }
  }
  while (i < code.length) {
    const ch = code[i]
    const next = code[i + 1]
    if (ch === '/' && next === '/') {
      i += 2
      while (i < code.length && code[i] !== '\n') i++
      out += ' '
    } else if (ch === '/' && next === '*') {
      i += 2
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++
      i += 2
      out += ' '
    } else if (ch === "'" || ch === '"') {
      const start = i + 1
      i++
      while (i < code.length && code[i] !== ch) i += code[i] === '\\' ? 2 : 1
      const value = code.slice(start, i)
      i++
      if (
        (inImportExport && lastToken === 'from' && prevToken !== '.') ||
        (lastToken === 'import' && prevToken !== '.') ||
        (lastToken === '(' && prevToken === 'import' && prevPrevToken !== '.')
      ) {
        foundImports.push(value)
        inImportExport = false
      }
      out += ' '
      pushToken(ch)
    } else if (ch === '`') {
      i++
      skipTemplateChunk()
    } else if (ch === '/' && (REGEX_PREV_PUNCT.has(lastToken) || REGEX_PREV_KEYWORDS.has(lastToken))) {
      i++
      let inClass = false
      while (i < code.length && (inClass || code[i] !== '/') && code[i] !== '\n') {
        if (code[i] === '\\') { i += 2; continue }
        if (code[i] === '[') inClass = true
        else if (code[i] === ']') inClass = false
        i++
      }
      if (code[i] === '/') i++
      out += ' '
      pushToken('/')
    } else if (ch === '}' && templateBraces.length > 0 && templateBraces[templateBraces.length - 1] === 0) {
      templateBraces.pop()
      i++
      skipTemplateChunk()
    } else if ((ch === '+' && next === '+') || (ch === '-' && next === '-')) {
      out += ch + next
      pushToken(ch + next)
      i += 2
    } else {
      if (ch === '{' && templateBraces.length > 0) templateBraces[templateBraces.length - 1]++
      else if (ch === '}' && templateBraces.length > 0) templateBraces[templateBraces.length - 1]--
      if (/[A-Za-z0-9_$]/.test(ch)) {
        const start = i
        while (i < code.length && /[A-Za-z0-9_$]/.test(code[i])) i++
        const word = code.slice(start, i)
        if ((word === 'import' || word === 'export') && lastToken !== '.') inImportExport = true
        else if (IMPORT_EXPORT_END.has(word) || (word === 'default' && lastToken === 'export')) inImportExport = false
        out += word
        pushToken(word)
      } else {
        out += ch
        if (!/\s/.test(ch)) {
          if (IMPORT_EXPORT_END.has(ch)) inImportExport = false
          pushToken(ch)
        }
        i++
      }
    }
  }
  return { stripped: out, imports: foundImports }
}

const stripNonCode = (code: string) => scanCode(code).stripped

const BROWSER_GLOBAL = /\b(window|document|localStorage|fetch|globalThis)\b/

describe('architecture', () => {
  for (const [name, rule] of Object.entries(ALLOWED)) {
    it(`${name}/ only imports what is allowed`, () => {
      const violations: string[] = []
      for (const file of files(join(SRC, name))) {
        for (const target of imports(file)) {
          if (target.startsWith('.')) {
            const other = layer(join(file, '..', target))
            if (other !== name && !rule.layers.includes(other)) violations.push(`${relative(SRC, file)} → ${target}`)
          } else if (!rule.packages.test(target)) {
            violations.push(`${relative(SRC, file)} → ${target}`)
          }
        }
      }
      expect(violations).toEqual([])
    })
  }

  // Inside the domain, seven groups by intent, with no cycle between them. materials (the catalog) is the base and design builds
  // on it; estimate (cut list, sheet layout, shopping list) reads a design; checks judges it; editing changes it; furniture turns a
  // plan or a request into one; session sits on top and nothing imports it. A new edge between groups has to be added here on
  // purpose. Loose files at the root (sources.ts, assumptions.ts) are shared by every group and import none.
  const GROUPS: Record<string, string[]> = {
    materials: [],
    design: ['materials'],
    estimate: ['design', 'materials'],
    checks: ['design', 'materials', 'estimate'],
    editing: ['design', 'materials', 'checks'],
    furniture: ['design', 'materials', 'estimate', 'checks', 'editing'],
    session: ['design', 'checks', 'editing', 'furniture'],
  }
  const DOMAIN = join(SRC, 'domain')
  const group = (path: string) => {
    const [first, ...rest] = relative(DOMAIN, path).split('/')
    return rest.length ? first : '(root)'
  }

  it('domain/ holds only its groups and what they all share', () => {
    const entries = readdirSync(DOMAIN).filter((name) => !/^(sources|assumptions)(\.test(-util)?)?\.ts$/.test(name))
    expect(entries.sort()).toEqual(Object.keys(GROUPS).sort())
  })

  it('each domain group only imports the groups allowed', () => {
    const violations: string[] = []
    for (const file of files(DOMAIN)) {
      const from = group(file)
      for (const target of imports(file).filter((t) => t.startsWith('.'))) {
        const to = group(join(file, '..', target))
        const allowed = from === '(root)' ? [] : [...GROUPS[from], '(root)']
        if (to !== from && !allowed.includes(to)) violations.push(`${relative(SRC, file)} → ${target}`)
      }
    }
    expect(violations).toEqual([])
  })

  it('domain/ does not touch the browser', () => {
    const uses = files(join(SRC, 'domain')).filter((f) => BROWSER_GLOBAL.test(stripNonCode(readFileSync(f, 'utf8'))))
    expect(uses.map((f) => relative(SRC, f))).toEqual([])
  })

  it('browser-global scanner ignores comments, strings, regexes, and template text while preserving interpolations', () => {
    expect(BROWSER_GLOBAL.test(stripNonCode('/* window */ // document\nconst a = "localStorage"; const b = \'fetch\'; const c = `window`;'))).toBe(false)
    expect(BROWSER_GLOBAL.test(stripNonCode('const r = /https?:\\/\\//; const x = window.location'))).toBe(true)
    expect(BROWSER_GLOBAL.test(stripNonCode('const r = /don\'t/; const x = document.body'))).toBe(true)
    expect(BROWSER_GLOBAL.test(stripNonCode('const r = /[/]/; const x = localStorage.getItem("k")'))).toBe(true)
    expect(BROWSER_GLOBAL.test(stripNonCode('const s = `prefix ${fetch("/api")} suffix`'))).toBe(true)
    expect(BROWSER_GLOBAL.test(stripNonCode('const s = `outer ${`inner ${window.innerWidth}`} document`'))).toBe(true)
    expect(BROWSER_GLOBAL.test(stripNonCode('const s = `${({ a: 1 }).a} window`'))).toBe(false)
    expect(BROWSER_GLOBAL.test(stripNonCode('globalThis["fetch"](url)'))).toBe(true)
    expect(BROWSER_GLOBAL.test(stripNonCode('const n = a / b / window.devicePixelRatio'))).toBe(true)
  })

  it('import scanner captures static, re-export, side-effect, and dynamic imports while ignoring comments and literals', () => {
    const sample = [
      "import { a } from './static'",
      "import type { T } from './types'",
      "export { default as B } from './reexport'",
      "export * from './all'",
      "import './side-effect'",
      "const dyn = () => import('./dynamic')",
      "const chunk = import(/* chunk */ './commented-arg')",
      'const interp = `${await import(\'./in-template-expr\')}`',
      "// import './line-comment'",
      "/* export * from './block-comment'; import('./block-dyn') */",
      'const str = "import \'./in-string\'"',
      "const tpl = `import('./in-template-text')`",
      "const re = /import 'in-regex'/",
      "const method = obj.import('./not-dynamic')",
      "export default function View() { return 'from \"not-an-import\"' }",
    ].join('\n')
    expect(scanCode(sample).imports).toEqual([
      './static',
      './types',
      './reexport',
      './all',
      './side-effect',
      './dynamic',
      './commented-arg',
      './in-template-expr',
    ])
  })

  it('composition.ts does not import the UI store', () => {
    const violations = imports(join(SRC, 'composition.ts')).filter((target) => target.startsWith('.') && /^ui\/store(\/|$)/.test(relative(SRC, join(SRC, target))))
    expect(violations).toEqual([])
  })

  it('src/ does not import from bench/ or scripts/', () => {
    const violations: string[] = []
    for (const file of files(SRC)) {
      for (const target of imports(file)) {
        if (target.startsWith('.')) {
          const rel = relative(SRC, join(file, '..', target)).replaceAll('\\', '/')
          if (/^\.\.\/(bench|scripts)(\/|$)/.test(rel)) violations.push(`${relative(SRC, file)} → ${target}`)
        } else if (/^(bench|scripts)(\/|$)/.test(target)) {
          violations.push(`${relative(SRC, file)} → ${target}`)
        }
      }
    }
    expect(violations).toEqual([])
  })
})
