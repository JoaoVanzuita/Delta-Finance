import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..')
const ROOTS = ['features', 'components'].map((dir) => join(SRC, dir))

function collect(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : collect(path)
    return path.endsWith('.tsx') ? [path] : []
  })
}

const FILES = ROOTS.flatMap(collect)

function offenders(pattern: RegExp): string[] {
  return FILES.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        pattern.test(line) ? [`${relative(SRC, file)}:${index + 1}`] : [],
      ),
  )
}

/** Regras do guarda. A parte B acrescenta aqui a lista de classes legadas. */
const RULES: ReadonlyArray<{ readonly name: string; readonly pattern: RegExp }> = [
  {
    name: 'valores arbitrários (use tokens de tokens.css; `[var(...)]` é permitido)',
    pattern: /\b(text|rounded|w|h|min-w)-\[(?!var\()/,
  },
]

describe('escala visual única', () => {
  it.each(RULES)('sem $name', ({ pattern }) => {
    expect(offenders(pattern)).toEqual([])
  })
})
