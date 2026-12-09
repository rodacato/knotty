import { test as base, expect, type ConsoleMessage, type Page } from '@playwright/test'

export { expect, type Page }

/**
 * Shared test runner that fails on any uncaught page error or console.error.
 * Every spec imports `test` from here instead of `@playwright/test`.
 */
export const test = base.extend<{ _noRuntimeErrors: void }>({
  _noRuntimeErrors: [
    async ({ page }, use, testInfo) => {
      const errors: string[] = []
      const onPageError = (error: Error) => {
        errors.push(`pageerror: ${error.stack ?? error.message}`)
      }
      const onConsole = (message: ConsoleMessage) => {
        if (message.type() === 'error') errors.push(`console.error: ${message.text()}`)
      }
      page.on('pageerror', onPageError)
      page.on('console', onConsole)
      try {
        await use()
      } finally {
        page.off('pageerror', onPageError)
        page.off('console', onConsole)
        if (errors.length > 0) {
          await testInfo.attach('runtime-errors', {
            body: errors.join('\n'),
            contentType: 'text/plain',
          })
        }
      }
      expect(errors, `Unexpected browser runtime errors:\n${errors.join('\n')}`).toEqual([])
    },
    { auto: true },
  ],
})

// Shared by the flows and the demo recordings: each step waits on what the person would see, never on a timer.

/** The catalog with nothing saved: every test starts in a fresh browser context. */
export async function openCatalog(page: Page) {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Encuentra tu próximo mueble.' })).toBeVisible()
}

/** A ficha from the catalog, through its adjustment screen, into the Studio. */
export async function openInStudio(page: Page, ficha: string) {
  await openCatalog(page)
  await page.getByRole('button', { name: new RegExp(`^${ficha} `) }).first().click()
  await expect(page.getByRole('heading', { name: ficha, level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Abrir en el Studio' }).click()
  await expect(studioTitle(page)).toHaveText(ficha)
}

/** The name of the open design, in the Studio's header. */
export const studioTitle = (page: Page) => page.getByRole('banner').getByRole('paragraph').first()

/** The measures line under it: «1950 × 900 × 290 mm · …». */
export const studioMeasures = (page: Page) => page.getByRole('banner').getByRole('paragraph').nth(1)

/** Sends a request through the Conversación, without an expert. */
export async function ask(page: Page, request: string) {
  const box = page.getByRole('textbox', { name: 'Mensaje para Knotty' })
  await box.fill(request)
  await box.press('Enter')
  await expect(page.getByRole('log', { name: 'Conversación' }).getByText(request)).toBeVisible()
}
