import { describe, expect, it } from 'vitest'
import { parsePrice } from './price'

describe('price entry in pesos', () => {
  it.each([['$ 1,250.50', 1250.5], ['0', 0], ['  ', null], ['12.90', 12.9]] as const)('reads %s', (text, amount) => {
    expect(parsePrice(text)).toBe(amount)
  })

  it.each(['-1000', '12,50', '1 5', '$', '12,3,4', '1e3', '1.234', '9'.repeat(400)])('refuses %s', (text) => {
    expect(parsePrice(text)).toBeUndefined()
  })
})
