import { describe, expect, it } from 'vitest'
import { valorEmReais } from 'src/components/atendimento/valorEmReais'

describe('Valores comerciais em BRL', () => {
  it.each([
    ['1.299,90', '1299.90'], ['1299,9', '1299.90'], ['R$ 1.299,90', '1299.90'],
    ['1.000', '1000.00'], ['1299.90', '1299.90'], ['0,01', '0.01'], ['0007', '7.00'],
    ['9.999.999.999,99', '9999999999.99'],
  ])('normaliza %s sem arredondar', (texto, decimal) => {
    expect(valorEmReais(texto)).toBe(decimal)
  })

  it.each(['', '-', '-1,00', '0', '0,00', '0.001', '1.2.3', '12.34,50', '1,299.90', '1,234', '1e3',
    '1.000,999', '1,', '10.000.000.000,00', '12345678901', '1 299,90'])('rejeita %s', texto => {
    expect(valorEmReais(texto)).toBeNull()
  })
})
