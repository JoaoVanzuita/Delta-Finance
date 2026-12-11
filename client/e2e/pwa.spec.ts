import { expect, test, type Page } from '@playwright/test'

import { seedDb } from './mocks/db'
import { installMockApi } from './mocks/mockApi'

async function waitForServiceWorker(page: Page) {
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
}

async function shellCacheSnapshot(page: Page) {
  return page.evaluate(async () => {
    const keys = await caches.keys()
    const entries: Record<string, string[]> = {}
    for (const key of keys) {
      const cache = await caches.open(key)
      entries[key] = (await cache.keys()).map((request) => new URL(request.url).pathname)
    }
    return { keys, entries }
  })
}

test('publica manifesto, ícones, atalho e worker do build', async ({ request }) => {
  const manifestResponse = await request.get('/manifest.webmanifest')
  expect(manifestResponse.ok()).toBe(true)
  expect(manifestResponse.headers()['content-type']).toContain('application/manifest+json')
  const manifest = (await manifestResponse.json()) as {
    name: string
    short_name: string
    lang: string
    scope: string
    display: string
    start_url: string
    theme_color: string
    background_color: string
    icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>
    shortcuts: Array<{ name: string; url: string }>
  }
  expect(manifest).toMatchObject({
    name: 'Delta Finance',
    short_name: 'Delta',
    lang: 'pt-BR',
    scope: '/',
    display: 'standalone',
    start_url: '/dashboard',
    theme_color: '#f5f7fb',
    background_color: '#f5f7fb',
  })
  expect(manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose ?? 'any'}`).sort()).toEqual([
    '192x192:any',
    '512x512:any',
    '512x512:maskable',
  ])
  expect(manifest.shortcuts).toContainEqual(
    expect.objectContaining({ name: 'Novo lançamento', url: '/dashboard?new=1' }),
  )

  for (const icon of manifest.icons) {
    const iconResponse = await request.get(icon.src)
    expect(iconResponse.ok(), icon.src).toBe(true)
    expect(iconResponse.headers()['content-type']).toContain('image/png')
    const buffer = await iconResponse.body()
    expect(buffer.subarray(1, 4).toString()).toBe('PNG')
  }

  const workerResponse = await request.get('/sw.js')
  expect(workerResponse.ok()).toBe(true)
  expect(workerResponse.headers()['content-type']).toContain('javascript')
  const workerText = await workerResponse.text()
  expect(workerText).toContain("const CACHE_PREFIX = 'delta-shell-'")
  expect(workerText).not.toContain('__DELTA_BUILD_VERSION__')
  const precacheMatch = workerText.match(/const PRECACHE = (\[[^\n]+\])/)
  expect(precacheMatch).toBeTruthy()
  const precache = JSON.parse(precacheMatch?.[1] ?? '[]') as string[]
  expect(precache).toContain('/index.html')
  expect(precache).toContain('/manifest.webmanifest')
  expect(precache).toContain('/icons/icon-192.png')
  expect(precache.some((path) => path === '/api' || path.startsWith('/api/'))).toBe(false)
})

test('registra o worker, mantém lista fechada e não cacheia API nem consultas', async ({
  page,
}) => {
  await installMockApi(page, seedDb())
  await waitForServiceWorker(page)

  const snapshot = await shellCacheSnapshot(page)
  expect(snapshot.keys.length).toBeGreaterThan(0)
  for (const key of snapshot.keys) {
    expect(key).toMatch(/^delta-shell-[a-f0-9]{12}$/)
  }
  const workerText = await (await page.request.get('/sw.js')).text()
  const precache = JSON.parse(
    workerText.match(/const PRECACHE = (\[[^\n]+\])/)?.[1] ?? '[]',
  ) as string[]
  for (const entries of Object.values(snapshot.entries)) {
    for (const path of entries) {
      expect(precache, path).toContain(path)
      expect(path.startsWith('/api')).toBe(false)
    }
  }

  // Um GET de API real não entra no Cache Storage.
  await page.goto('/transactions')
  await page.waitForLoadState('networkidle')
  const afterApi = await shellCacheSnapshot(page)
  for (const entries of Object.values(afterApi.entries)) {
    expect(entries.some((path) => path.startsWith('/api'))).toBe(false)
  }

  // Um POST real também atravessa o worker sem ser gravado nem enfileirado.
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Novo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await dialog.getByLabel('Conta', { exact: true }).selectOption('acc-cash')
  // Com mouse o valor é digitado; o teclado numérico só aparece em tela de toque.
  await dialog.getByRole('textbox', { name: 'Valor', exact: true }).fill('12,50')
  await dialog.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(page.getByText('Lançamento registrado.')).toBeVisible()

  const afterPost = await shellCacheSnapshot(page)
  for (const entries of Object.values(afterPost.entries)) {
    expect(entries.some((path) => path.startsWith('/api'))).toBe(false)
  }
})

test('serve o shell offline sem enfileirar API ou POST ao reconectar', async ({
  page,
  context,
}) => {
  await installMockApi(page, seedDb())
  await waitForServiceWorker(page)
  let posts = 0
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/api/v1/')) posts += 1
  })

  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page).toHaveTitle('Delta Finance')
  await page.waitForFunction(() => (document.getElementById('root')?.childElementCount ?? 0) > 0)

  const offlineSnapshot = await shellCacheSnapshot(page)
  for (const entries of Object.values(offlineSnapshot.entries)) {
    expect(entries.some((path) => path.startsWith('/api'))).toBe(false)
  }

  await context.setOffline(false)
  await page.waitForTimeout(500)
  expect(posts).toBe(0)
})

test('logout limpa todos os caches do shell mesmo com duas abas', async ({ page, context }) => {
  await installMockApi(page, seedDb())
  await waitForServiceWorker(page)

  const second = await context.newPage()
  await installMockApi(second, seedDb())
  await second.goto('/dashboard')
  await second.waitForLoadState('networkidle')

  await page.getByRole('button', { name: /Menu da conta/ }).click()
  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()

  await expect
    .poll(
      async () =>
        (await shellCacheSnapshot(page)).keys.filter((key) => key.startsWith('delta-shell-'))
          .length,
    )
    .toBe(0)
  await expect
    .poll(
      async () =>
        (await shellCacheSnapshot(second)).keys.filter((key) => key.startsWith('delta-shell-'))
          .length,
    )
    .toBe(0)
})
