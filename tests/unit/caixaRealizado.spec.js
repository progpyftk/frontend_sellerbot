import { describe, expect, it } from 'vitest'

import {
  contasDesatualizadas,
  diasDoRealizado,
  marca,
  marcasDoResumo,
  saltoEntreRealizadoEProjecao,
  serieRealizadoProjetado,
} from 'src/utils/projecaoCaixa'

// Payload no formato de `GET /api/financeiro/projecao-caixa/realizado/` (FIN-62), reduzido ao que a tela lê.
const REALIZADO = {
  politica: { saldo_minimo: '25000.00' },
  contas: [
    { banco: 'inter', desatualizada: false },
    { banco: 'mercadopago', desatualizada: true, saldo_em: '2026-12-01' },
  ],
  resumo: { por_marca: { sem_classificacao: 2, abaixo_do_minimo: 1, desconhecida: 1 } },
  dias: [
    { data: '2026-12-04', saldo: '30000.00', saldo_esperado: '31000.00', marcas: [] },
    { data: '2026-12-05', saldo: '24000.00', saldo_esperado: '30500.00', marcas: [{ tipo: 'abaixo_do_minimo' }, { tipo: 'sem_classificacao' }] },
    { data: '2026-12-06', saldo: '26000.00', saldo_esperado: null, marcas: [{ tipo: 'sem_classificacao' }] },
  ],
}

const PROJECAO = {
  cenarios: { meta: { diario: [{ data: '2026-12-07', saldo: '25500.00' }, { data: '2026-12-08', saldo: '25000.00' }] } },
}

describe('série realizado × projetado', () => {
  it('passado com realizado e esperado; futuro com a projeção emendada no saldo de hoje', () => {
    const s = serieRealizadoProjetado(REALIZADO, PROJECAO, 'meta')
    expect(s.rotulos).toEqual(['04/12', '05/12', '06/12', '07/12', '08/12'])
    const [real, esperado, projetado] = s.series
    expect(real.valores).toEqual([30000, 24000, 26000, null, null])
    expect(esperado.valores).toEqual([31000, 30500, null, null, null])
    expect(projetado.valores).toEqual([null, null, 26000, 25500, 25000])
    expect(s.minimo).toEqual([25000, 25000, 25000, 25000, 25000])
    expect(projetado.rotulo).toBe('Projetado — Meta')
  })

  it('a projeção parte do saldo que ela usou; o salto para o realizado é medido', () => {
    const comSaldo = { ...PROJECAO, saldo: { total: '24000.00' } }
    expect(serieRealizadoProjetado(REALIZADO, comSaldo).series[2].valores).toEqual([null, null, 24000, 25500, 25000])
    expect(saltoEntreRealizadoEProjecao(REALIZADO, comSaldo)).toEqual({ realizado: 26000, projecao: 24000, diferenca: 2000 })
    expect(saltoEntreRealizadoEProjecao(REALIZADO, { saldo: { total: '26000.50' } })).toBeNull()
    expect(saltoEntreRealizadoEProjecao({}, comSaldo)).toBeNull()
  })

  it('sem projeção, só o passado; sem nada, vazio', () => {
    expect(serieRealizadoProjetado(REALIZADO, {}).rotulos).toHaveLength(3)
    expect(serieRealizadoProjetado({}, {}).rotulos).toEqual([])
  })
})

describe('tabela do realizado', () => {
  it('mais recente primeiro e filtros por inconsistência e por marca', () => {
    expect(diasDoRealizado(REALIZADO).map((d) => d.data)).toEqual(['2026-12-06', '2026-12-05', '2026-12-04'])
    expect(diasDoRealizado(REALIZADO, { soComMarca: true })).toHaveLength(2)
    expect(diasDoRealizado(REALIZADO, { tipo: 'abaixo_do_minimo' }).map((d) => d.data)).toEqual(['2026-12-05'])
  })

  it('marcas do resumo na ordem de gravidade, ignorando as desconhecidas', () => {
    expect(marcasDoResumo(REALIZADO.resumo).map((m) => [m.tipo, m.dias])).toEqual([
      ['abaixo_do_minimo', 1],
      ['sem_classificacao', 2],
    ])
    expect(marca('xyz')).toMatchObject({ rotulo: 'xyz', variante: 'slate' })
  })

  it('contas com extrato atrasado', () => {
    expect(contasDesatualizadas(REALIZADO).map((c) => c.banco)).toEqual(['mercadopago'])
  })
})
