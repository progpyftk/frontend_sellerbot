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

describe('INV-10: faixa do % pago e contas', () => {
  it('mostra a faixa só quando pior e melhor caso diferem', async () => {
    const { faixaPct } = await import('src/utils/estoquePago')
    expect(faixaPct(0, 1)).toBe('0,0% a 100,0%')
    expect(faixaPct(0.4101, 0.4897)).toBe('41,0% a 49,0%')
    expect(faixaPct(1, 1)).toBe('100,0%')
    expect(faixaPct(0.629, undefined)).toBe('62,9%')
  })

  it('soma as contas por situação', async () => {
    const { totaisDasContas } = await import('src/utils/estoquePago')
    const t = totaisDasContas([
      { situacao: 'a_vencer', valor: 600.1 },
      { situacao: 'vencido_sem_banco', valor: 5812.8 },
      { situacao: 'a_vencer', valor: 0.2 },
    ])
    expect(t).toEqual({ a_vencer: 600.3, vencido_sem_banco: 5812.8, pago_sem_baixa: 0, total: 6413.1 })
    expect(totaisDasContas(null).total).toBe(0)
  })
})
