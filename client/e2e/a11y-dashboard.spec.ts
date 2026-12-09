import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { installMockApi } from './mocks/mockApi'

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
        const nav = page.getByRole('navigation', { name: 'Navegação principal' })
        await expect(nav).toBeVisible()
        const navigation = await new AxeBuilder({ page: page as never })
          .withTags(WCAG_TAGS)
          .include('nav')
          .analyze()
        expect(navigation.violations, JSON.stringify(navigation.violations, null, 2)).toEqual([])
      }
    }
  })
}
