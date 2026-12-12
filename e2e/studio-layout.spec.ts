import { expect, openInStudio, test } from './helpers'

test('short screens leave room for the drawing and tablet editing keeps the active step', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openInStudio(page, 'Librero abierto')
  const canvas = page.getByRole('img', { name: /^Librero abierto en 3D/ }).locator('canvas')
  const prepare = page.getByRole('button', { name: 'Preparar materiales' })
  await expect.poll(async () => {
    const scene = await canvas.boundingBox()
    const action = await prepare.boundingBox()
    return scene && action && scene.height > 0 && scene.y + scene.height <= action.y
  }).toBe(true)
  const camera = await page.getByLabel('Vista de la cámara').boundingBox()
  const edit = await page.getByRole('button', { name: 'Editar: Exterior' }).boundingBox()
  expect(camera && edit && camera.y >= edit.y && camera.y < edit.y + edit.height).toBe(true)
  await page.setViewportSize({ width: 768, height: 840 })
  await page.getByRole('button', { name: 'Editar: Exterior' }).click()
  const row = page.getByRole('button', { name: /5\s+Base/i })
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await page.setViewportSize({ width: 1024, height: 768 })
  const steps = page.getByRole('navigation', { name: 'Pasos' })
  await expect(steps.getByRole('button', { name: /5\. Base/i })).toHaveAttribute('aria-current', 'step')
  await page.evaluate(() => document.fonts.ready)
  const clipped = await steps.getByRole('button').evaluateAll((buttons) =>
    buttons.filter((button) => {
      if (button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight) return true
      return [...button.children].some((label) => {
        const style = getComputedStyle(label)
        return (style.overflowY !== 'visible' && label.scrollHeight > label.clientHeight)
          || (style.overflowX !== 'visible' && label.scrollWidth > label.clientWidth)
      })
    }).map((button) => button.textContent),
  )
  expect(clipped).toEqual([])
  await page.getByRole('button', { name: 'Terminar de editar' }).click()
  await expect(prepare).toBeVisible()
})

test('Materials reveals the pending question and identifies a selected cut on its sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openInStudio(page, 'Librero abierto')
  await page.getByRole('button', { name: 'Preparar materiales' }).click()
  await page.getByRole('button', { name: 'Revisar y ver materiales' }).click()
  const next = page.getByRole('button', { name: /Siguiente: Anclajes al muro/ })
  await expect(next).toBeVisible()
  const sheet = page.getByRole('group', { name: 'Acomodo de la hoja 1' }).first()
  const cut = sheet.getByRole('button', { name: /Lateral izquierdo/ })
  await cut.press('Enter')
  await expect(cut).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('figure').filter({ has: cut }).getByRole('status')).toHaveText(/1\. Lateral izquierdo\s*1950 × 284 mm/)
  await next.click()
  await expect(page.getByRole('radio', { name: 'No sé', exact: true })).toBeFocused()
  const question = page.getByText(/¿De qué es el muro donde va/)
  await expect.poll(async () => {
    const header = await page.getByRole('banner').boundingBox()
    const target = await question.boundingBox()
    return header && target && target.y >= header.y + header.height && target.y + target.height <= 844
  }).toBe(true)
})
