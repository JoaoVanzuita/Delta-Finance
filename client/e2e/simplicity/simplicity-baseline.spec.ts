/**
 * Linha de base de simplicidade da interface (mobile 390×844, tema claro).
 *
 * Mede cada destino principal com os mesmos dados fictícios das capturas
 * (`screenshots/db.ts` + `screenshots/mockApi.ts`) e grava o resultado em
 * `e2e/simplicity/baseline/`. Não faz parte da suíte normal (`npm run test:e2e`
 * ignora este diretório); rode com `npm run simplicity:measure`.
 *
 * Regras de contagem: veja `baseline/README.md`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test, type Page } from '@playwright/test'

import { seedDb } from '../../screenshots/db'
import { installMockApi } from '../../screenshots/mockApi'

const OUTPUT_DIR = fileURLToPath(new URL('./baseline', import.meta.url))
const OUTPUT_FILE = path.join(OUTPUT_DIR, process.env.SIMPLICITY_OUT ?? 'baseline-2026-12-08.json')
const VIEWPORT = { width: 390, height: 844 }

const ROUTES = [
  { id: 'inicio', name: 'Início', route: '/dashboard' },
  { id: 'transacoes', name: 'Transações', route: '/transactions' },
  { id: 'contas', name: 'Contas e cartões', route: '/accounts' },
  {
    id: 'cartao',
    name: 'Detalhe do cartão',
    // O mock só tem fatura em novembro/2026; sem `month` o cartão cairia no mês corrente (404).
    route: '/cards/acc-card?month=2026-11&invoiceId=inv-open',
  },
  { id: 'orcamento', name: 'Orçamento', route: '/budgets' },
  { id: 'contas-fixas', name: 'Contas fixas', route: '/recurring' },
  { id: 'metas', name: 'Metas', route: '/goals' },
  { id: 'investimentos', name: 'Investimentos', route: '/investments' },
  { id: 'patrimonio', name: 'Patrimônio', route: '/wealth' },
  { id: 'configuracoes', name: 'Configurações', route: '/settings' },
] as const

interface Metrics {
  numbersInFold: number
  wordsInFold: number
  wordsTotal: number
  controls: number
  firstDataY: number | null
  uppercaseLabels: number
}

const results: Array<{ id: string; name: string; route: string; finalPath: string } & Metrics> = []

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body),
})

/**
 * O mock das capturas (`screenshots/mockApi.ts`) não cobre alguns endpoints e responderia 404,
 * medindo um estado de erro em vez da tela. Estes complementos (valores sintéticos, no formato
 * dos mocks de `budgets.spec.ts`, `investments.spec.ts` e `transactions-totals.spec.ts`) são
 * registrados depois e têm prioridade. Todo o resto vem do mock das capturas.
 */
async function installSupplementalMocks(page: Page): Promise<void> {
  const group = (
    scope: string,
    categoryId: string | null,
    name: string,
    spent: number,
    limit: number | null,
  ) => ({
    scope,
    categoryId,
    categoryName: name,
    canSetLimit: scope !== 'UNCATEGORIZED',
    limitVersion: limit ? 1 : null,
    limitWriteToken: limit ? `token-${categoryId ?? scope}` : null,
    spent: spent.toFixed(2),
    limit: limit?.toFixed(2) ?? null,
    remaining: limit ? (limit - spent).toFixed(2) : null,
    percentage: limit ? String((spent / limit) * 100) : null,
    band: limit ? (spent / limit >= 0.8 ? 'NEAR' : 'NORMAL') : null,
    excludedCount: 0,
  })
  await page.route('**/api/v1/budgets/months/*', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const month = new URL(route.request().url()).pathname.split('/').pop() ?? '2026-12'
    return route.fulfill({
      ...json({
        month,
        periodStart: `${month}-01`,
        periodEnd: `${month}-28`,
        timeZone: 'America/Sao_Paulo',
        currency: 'BRL',
        general: group('GENERAL', null, 'Mês inteiro', 820, 1500),
        categories: [
          group('CATEGORY', 'cat-food', 'Alimentação', 520, 600),
          group('CATEGORY', 'cat-transport', 'Transporte', 180, 300),
          group('CATEGORY', 'cat-leisure', 'Lazer', 120, null),
        ],
        quality: { coverage: 'COMPLETE', freshness: 'NOT_APPLICABLE', reason: null, sources: [] },
      }),
      headers: { 'Spending-Revision': 'rev-baseline' },
    })
  })
  await page.route('**/api/v1/investments/returns*', (route) =>
    route.fulfill(
      json({
        from: '2026-11',
        to: '2026-12',
        assetClass: null,
        currency: 'BRL',
        preference: null,
        months: ['2026-11', '2026-12'].map((month) => ({
          month,
          startDate: `${month}-01`,
          endDate: `${month}-28`,
          throughToday: month === '2026-12',
          startValue: '50000.00',
          endValue: '50400.00',
          netApplied: '0.00',
          income: '400.00',
          appreciation: '0.00',
          gain: '400.00',
          rate: '0.800000',
          reference: null,
          differencePp: null,
          quality: 'COMPLETE',
          reasons: [],
        })),
        accumulated: { from: '2026-11', to: '2026-12', rate: '1.600000', quality: 'COMPLETE' },
      }),
    ),
  )
  await page.route('**/api/v1/investments/perimeter-suggestions*', (route) =>
    route.fulfill(json({ items: [] })),
  )
  await page.route('**/api/v1/tags*', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill(json({ tags: [] }))
  })
  await page.route('**/api/v1/transactions/summary*', (route) =>
    route.fulfill(
      json({
        scope: 'MONTH',
        from: '2026-12-01',
        to: '2026-12-31',
        income: '5200.00',
        expenses: '2310.45',
        result: '2889.55',
        countedCount: 13,
        excluded: [],
        otherCurrencies: [],
        carriedInstallments: { count: 0, amount: '0.00' },
        months: [{ month: '2026-12', expenses: '2310.45' }],
        coverage: { status: 'FULL', indexedCount: 13, totalCount: 13 },
      }),
    ),
  )
}

/** Executa no navegador. Mantida autocontida (sem imports) por causa do `evaluate`. */
function measure(foldHeight: number): Metrics {
  const MONEY = /R\$\s?-?[\d.]+,\d{2}/g
  const PERCENT = /-?\d+(?:[.,]\d+)?\s?%/g
  const DATE = /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g
  const LOOSE = /(?<![\d.,])\d{2,}(?![\d.,]*\d)/g

  const isVisible = (el: Element): boolean => {
    for (let node: Element | null = el; node; node = node.parentElement) {
      if (node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('hidden')) return false
      const style = getComputedStyle(node)
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false
      }
    }
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }

  let numbersInFold = 0
  let wordsInFold = 0
  let wordsTotal = 0
  let firstDataY: number | null = null

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement
    const text = (node.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ')
    if (!parent || !text.trim()) continue
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName) || !isVisible(parent)) continue

    const range = document.createRange()
    range.selectNodeContents(node)
    const rect = range.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) continue
    const inFold = rect.top < foldHeight && rect.bottom > 0

    const words = text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length
    wordsTotal += words
    if (inFold) wordsInFold += words

    const money = text.match(MONEY) ?? []
    if (money.length > 0 && firstDataY === null) {
      firstDataY = Math.round(rect.top + window.scrollY)
    }
    if (inFold) {
      let rest = text.replace(MONEY, ' ')
      const percents = rest.match(PERCENT) ?? []
      rest = rest.replace(PERCENT, ' ').replace(DATE, ' ')
      const loose = rest.match(LOOSE) ?? []
      numbersInFold += money.length + percents.length + loose.length
    }
  }

  const controlSelector =
    'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab]'
  const controls = Array.from(document.querySelectorAll(controlSelector)).filter(
    (el) => !el.matches(':disabled') && isVisible(el),
  ).length

  let uppercaseLabels = 0
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    const hasOwnText = Array.from(el.childNodes).some(
      (child) => child.nodeType === Node.TEXT_NODE && (child.textContent ?? '').trim() !== '',
    )
    if (hasOwnText && isVisible(el) && getComputedStyle(el).textTransform === 'uppercase') {
      uppercaseLabels += 1
    }
  }

  return { numbersInFold, wordsInFold, wordsTotal, controls, firstDataY, uppercaseLabels }
}

test.describe('Linha de base de simplicidade (390×844, claro)', () => {
  test.afterAll(() => {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
    const payload = {
      generatedAt: new Date().toISOString(),
      viewport: VIEWPORT,
      theme: 'light',
      dataSource: 'fixtures:screenshots/db.ts (seedDb)',
      routes: ROUTES.map((entry) => results.find((result) => result.id === entry.id)).filter(
        Boolean,
      ),
    }
    fs.writeFileSync(OUTPUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  })

  for (const entry of ROUTES) {
    test(`${entry.name} (${entry.route})`, async ({ page }) => {
      await installMockApi(page, seedDb(), { authenticated: true })
      await installSupplementalMocks(page)
      await page.setViewportSize(VIEWPORT)
      await page.emulateMedia({ colorScheme: 'light' })
      const failed: string[] = []
      page.on('response', (res) => {
        if (res.url().includes('/api/') && res.status() >= 400)
          failed.push(`${res.status()} ${res.url()}`)
      })
      await page.goto(entry.route)
      await page.waitForLoadState('networkidle')
      await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 5_000 })
      await page.waitForFunction(
        () => document.documentElement.getAttribute('data-theme') === 'light',
      )
      await page.waitForTimeout(400)

      const metrics = await page.evaluate(measure, VIEWPORT.height)
      const finalPath = new URL(page.url()).pathname + new URL(page.url()).search
      expect(failed, `chamadas de API com erro em ${entry.route}`).toEqual([])
      results.push({ ...entry, finalPath, ...metrics })
      expect(metrics.wordsTotal).toBeGreaterThan(0)
    })
  }
})
