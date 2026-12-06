import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { installMockApi } from '../screenshots/mockApi'

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const VIEWPORTS = [360, 390, 768, 1024, 1280, 1440] as const

for (const width of VIEWPORTS) {
  test(`axe e teclado no Dashboard/navegação em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 })
    await installMockApi(page)

    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      await page.goto('/dashboard')
      await page.waitForLoadState('networkidle')
      await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible()

      const dashboard = await new AxeBuilder({ page: page as never }).withTags(WCAG_TAGS).analyze()
      expect(dashboard.violations, JSON.stringify(dashboard.violations, null, 2)).toEqual([])

      if (width < 768) {
        await page.getByRole('button', { name: 'Abrir navegação' }).click()
        const drawer = page.getByRole('dialog', { name: 'Navegação' })
        await expect(drawer).toBeVisible()
        const navigation = await new AxeBuilder({ page: page as never })
          .withTags(WCAG_TAGS)
          .include('[role="dialog"]')
          .analyze()
        expect(navigation.violations, JSON.stringify(navigation.violations, null, 2)).toEqual([])
        await page.keyboard.press('Escape')
        await expect(drawer).toBeHidden()
      }
    }
  })
}

for (const width of [390, 1280] as const) {
  test(`modal de análise tem proporção adequada e não tem violações em ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 })
    await installMockApi(page)
    await page.goto('/dashboard')
    await page.getByRole('button', { name: 'Ver análise' }).click()
    const dialog = page.getByRole('dialog', { name: 'Análise do período' })
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    const expectedMin = width < 768 ? width - 1 : 800
    const expectedMax = width < 768 ? width + 1 : 1000
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(expectedMin)
    expect(box?.width ?? expectedMax).toBeLessThanOrEqual(expectedMax)
    await expect(page).toHaveURL(/analise=1/)
    const result = await new AxeBuilder({ page: page as never })
      .withTags(WCAG_TAGS)
      .include('[role="dialog"]')
      .analyze()
    expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([])
    await dialog.getByRole('button', { name: 'Voltar ao resumo' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: 'Ver análise' })).toBeFocused()
  })
}

test('controle de ocultação é acessível e operável por teclado em 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installMockApi(page)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')

  const toggle = page.getByRole('button', { name: 'Ocultar valores' })
  const box = await toggle.boundingBox()
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
  await toggle.focus()
  await expect(toggle).toBeFocused()
  await page.keyboard.press('Enter')
  const show = page.getByRole('button', { name: 'Mostrar valores' })
  await expect(show).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('R$ ••••').first()).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Ocultar valores' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(page.getByText(/R\$\s*6\.682,10/).first()).toBeVisible()
})
