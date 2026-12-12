import { expect, openCatalog, test } from './helpers'

test('one online catalog visit prepares an unopened piece and its materials offline', async ({ page, context }) => {
  await openCatalog(page)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Encuentra tu próximo mueble.' })).toBeVisible()
  await page.getByRole('button', { name: /^Librero abierto / }).first().click()
  await page.getByRole('button', { name: 'Abrir en el Studio' }).click()
  await page.getByRole('button', { name: 'Preparar materiales' }).click()
  await page.getByRole('button', { name: 'Revisar y ver materiales' }).click()
  await expect(page.getByRole('heading', { name: 'Se puede hacer' })).toBeVisible()
})
