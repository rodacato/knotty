import { expect, openCatalog, test } from './helpers'

test('switching the expert resets the unfinished form', async ({ page }) => {
  await openCatalog(page)
  await page.getByRole('button', { name: 'Conectar experto' }).first().click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel(/Llave de tu experto/)
  await field.fill('example-only')
  await dialog.getByText('OpenAI', { exact: true }).click()
  await expect(field).toHaveValue('')
  await expect(dialog.getByLabel('Modelo', { exact: true })).toHaveValue('')
})
