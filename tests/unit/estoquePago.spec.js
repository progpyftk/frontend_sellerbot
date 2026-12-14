import { describe, expect, it } from 'vitest'

import {
  formatarCnpjSimples,
  formatarDataIso,
  formatarPct,
  linhasComTotal,
  variacaoSemanal,
  varianteDoPct,
} from 'src/utils/estoquePago'

const quadro = {
  data: '2026-12-14',
  categorias: [{ categoria: 'Adubos', estoque: 68816.78, pago: 28225.14, pct_pago: 0.4101 }],
  total: { estoque: 165587, pago: 104123.93, pct_pago: 0.6288, aberto_total: 61463.07 },
  historico: [
    { data: '2026-12-07', estoque: 160000, pct_pago: 0.6, aberto_total: 64000 },
    { data: '2026-12-14', estoque: 165587, pct_pago: 0.6288, aberto_total: 61463.07 },
  ],
}

describe('estoque pago (INV-9)', () => {
  it('formata data, % e CNPJ', () => {
    expect(formatarDataIso('2026-12-14')).toBe('14/12/2026')
    expect(formatarDataIso(null)).toBe('—')
    expect(formatarPct(0.6288)).toBe('62,9%')
    expect(formatarPct(undefined)).toBe('—')
    expect(formatarCnpjSimples('41641514000103')).toBe('41.641.514/0001-03')
  })

  it('cor do % pago', () => {
    expect(varianteDoPct(0.41)).toBe('red')
    expect(varianteDoPct(0.63)).toBe('amber')
    expect(varianteDoPct(0.834)).toBe('green')
  })

  it('a tabela termina na linha de total', () => {
    const linhas = linhasComTotal(quadro)
    expect(linhas).toHaveLength(2)
    expect(linhas[1]).toMatchObject({ categoria: 'Total', _total: true, estoque: 165587 })
    expect(linhasComTotal({ categorias: [] })).toEqual([])
  })

  it('variação contra a semana anterior', () => {
    const v = variacaoSemanal(quadro)
    expect(v.dataAnterior).toBe('2026-12-07')
    expect(v.pctPago).toBeCloseTo(0.0288, 4)
    expect(v.abertoTotal).toBeCloseTo(-2536.93, 2)
    expect(variacaoSemanal({ ...quadro, data: '2026-12-07' })).toBeNull()
  })
})
