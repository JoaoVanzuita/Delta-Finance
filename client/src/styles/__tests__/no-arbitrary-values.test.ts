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
  {
    name: 'classes tipográficas legadas (use text-copy, text-secondary, text-hero, text-title, text-section-title, text-danger, text-attention)',
    pattern:
      /(?<![\w-])(text-body-sm|text-caption|text-metric-(xl|lg|md|sm)|text-expense|text-warning)(?![\w-])/,
  },
]

/** Primitivas v1 proibidas em `features`. A parte 16b esvazia esta lista. */
const V1_IMPORT = /from '@\/components\/ui\/(card|table|tabs|badge)'/
const V1_ALLOWLIST: readonly string[] = [
  'features/integration/components/InstitutionConnectionCard.tsx',
  'features/integration/pages/IntegrationSetupPage.tsx',
  'features/integration/components/ConnectionResultSummary.tsx',
  'features/integration/components/SyncStatusPanel.tsx',
  'features/integration/components/ConnectionQualityDrawer.tsx',
  'features/investments/components/InvestmentCoverage.tsx',
  'features/auth/pages/AccountSettingsPage.tsx',
  'features/auth/pages/LoginPage.tsx',
  'features/auth/pages/RegisterPage.tsx',
  'features/privacy/pages/PrivacySettingsPage.tsx',
  'features/categorization/pages/CategorizationRulesPage.tsx',
]

describe('primitivas v1', () => {
  it('nenhum arquivo de features importa card, table, tabs ou badge v1', () => {
    const found = FILES.filter((file) => {
      const rel = relative(SRC, file)
      return (
        rel.startsWith('features/') &&
        !V1_ALLOWLIST.includes(rel) &&
        V1_IMPORT.test(readFileSync(file, 'utf8'))
      )
    }).map((file) => relative(SRC, file))
    expect(found).toEqual([])
  })
})

describe('escala visual única', () => {
  it.each(RULES)('sem $name', ({ pattern }) => {
    expect(offenders(pattern)).toEqual([])
  })
})
