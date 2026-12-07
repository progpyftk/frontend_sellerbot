import { describe, expect, it } from 'vitest'

import {
  bloco,
  diasDoMes,
  filtrarLinhas,
  linhasDoDia,
  mesInicial,
  periodosDoLivro,
  ponteDaQueda,
  principaisMotivos,
  rotuloDiaCurto,
  serieDoLivro,
} from 'src/utils/livroCaixa'

// Payload no formato de `GET /api/financeiro/projecao-caixa/livro/` (FIN-62), reduzido ao que a tela lê.
const QUEDA = {
  pico: '2026-03-15',
  saldo_pico: '182843.00',
  vale: '2026-10-10',
  saldo_vale: '6465.00',
  queda: '176378.00',
  dias: 209,
  ajuste: '0.00',
  por_tipo: [
    { tipo: 'operacao', rotulo: 'Operação', entradas: '576710.00', saidas: '530516.00', liquido: '46194.00' },
    { tipo: 'financiamento', rotulo: 'Empréstimos e retiradas', entradas: '0.00', saidas: '111900.00', liquido: '-111900.00' },
    { tipo: 'investimento', rotulo: 'Investimentos', entradas: '0.00', saidas: '79500.00', liquido: '-79500.00' },
    { tipo: 'sem_classificacao', rotulo: 'Sem classificação', entradas: '0.00', saidas: '31172.00', liquido: '-31172.00' },
  ],
  por_motivo: [
    { motivo: 'Despesas com pessoal', tipo: 'operacao', saidas: '153000.00', liquido: '-153000.00' },
    { motivo: 'Imobilizado', tipo: 'investimento', saidas: '79500.00', liquido: '-79500.00' },
    { motivo: 'Empréstimos', tipo: 'financiamento', saidas: '64900.00', liquido: '-64900.00' },
    { motivo: 'Retiradas dos sócios', tipo: 'financiamento', saidas: '47000.00', liquido: '-47000.00' },
  ],
}

const LIVRO = {
  dias: [
    { data: '2026-10-09', mes: '2026-10', saldo_fim: '7000.00', linhas: 3 },
    { data: '2026-10-10', mes: '2026-10', saldo_fim: '6465.00', linhas: 0 },
    { data: '2026-11-01', mes: '2026-11', saldo_fim: null, linhas: 1 },
  ],
  meses: [{ mes: '2026-10' }, { mes: '2026-11' }],
  maior_queda: QUEDA,
}

describe('período', () => {
  it('12 meses começa no dia 1 de onze meses atrás; o ano, em 1º de janeiro', () => {
    const p = periodosDoLivro('2026-12-06')
    expect(p.find((x) => x.id === '12m')).toMatchObject({ de: '2026-01-01', ate: '2026-12-06' })
    expect(p.find((x) => x.id === 'ano')).toMatchObject({ rotulo: '2026', de: '2026-01-01' })
    expect(p.find((x) => x.id === '3m').de).toBe('2026-10-01')
    expect(periodosDoLivro('2026-02-10').find((x) => x.id === '6m').de).toBe('2025-09-01')
  })
})

describe('gráfico', () => {
  it('saldo de cada dia (buraco quando não há saldo) e a linha do mínimo', () => {
    const s = serieDoLivro(LIVRO, '25000.00')
    expect(s.rotulos).toEqual(['09/10/26', '10/10/26', '01/11/26'])
    expect(s.series[0].valores).toEqual([7000, 6465, null])
    expect(s.minimo).toEqual([25000, 25000, 25000])
    expect(serieDoLivro(LIVRO).minimo).toEqual([])
    expect(serieDoLivro({}).rotulos).toEqual([])
    expect(rotuloDiaCurto('')).toBe('—')
  })
})

describe('ponte da maior queda', () => {
  it('pico → blocos (o que mais tirou primeiro, com os motivos) → vale', () => {
    const p = ponteDaQueda(QUEDA)
    expect(p.map((l) => l.tipo)).toEqual(['saldo', 'financiamento', 'investimento', 'sem_classificacao', 'operacao', 'saldo'])
    expect(p[0]).toMatchObject({ rotulo: 'Saldo em 15/03/2026 (o pico)', valor: '182843.00' })
    expect(p.at(-1)).toMatchObject({ rotulo: 'Saldo em 10/10/2026 (o vale)', valor: '6465.00' })
    expect(p[1].motivos.map((m) => m.motivo)).toEqual(['Empréstimos', 'Retiradas dos sócios'])
  })

  it('ajuste só aparece quando mexeu no saldo', () => {
    expect(ponteDaQueda(QUEDA).some((l) => l.tipo === 'ajuste')).toBe(false)
    expect(ponteDaQueda({ ...QUEDA, ajuste: '-6000.00' }).some((l) => l.tipo === 'ajuste')).toBe(true)
    expect(ponteDaQueda(null)).toEqual([])
  })
})

describe('meses, dias e linhas', () => {
  it('bloco do mês e principais motivos de saída', () => {
    expect(bloco(QUEDA.por_tipo, 'investimento').liquido).toBe('-79500.00')
    expect(bloco([], 'investimento')).toBeNull()
    const mes = { por_motivo: [{ motivo: 'Receitas', saidas: '0.00' }, ...QUEDA.por_motivo] }
    expect(principaisMotivos(mes, 2).map((m) => m.motivo)).toEqual(['Despesas com pessoal', 'Imobilizado'])
  })

  it('dias do mês, com e sem os dias parados', () => {
    expect(diasDoMes(LIVRO, '2026-10').map((d) => d.data)).toEqual(['2026-10-09', '2026-10-10'])
    expect(diasDoMes(LIVRO, '2026-10', { soComMovimento: true }).map((d) => d.data)).toEqual(['2026-10-09'])
  })

  it('mês inicial é o do vale; sem queda, o último', () => {
    expect(mesInicial(LIVRO)).toBe('2026-10')
    expect(mesInicial({ meses: LIVRO.meses })).toBe('2026-11')
    expect(mesInicial({})).toBeNull()
  })

  it('filtro das linhas: transferência escondida por padrão, motivo, sentido e busca', () => {
    const linhas = [
      { id: 1, data: '2026-10-09', valor: '-14000.00', motivo: 'Sem classificação', descricao: 'PIX JOSE', contraparte: '', rotulo: 'Sem classificação', banco: 'inter', transferencia: false },
      { id: 2, data: '2026-10-09', valor: '3000.00', motivo: 'Receitas', descricao: 'Liberação', contraparte: '', rotulo: 'Repasse', banco: 'mercadopago', transferencia: false },
      { id: 3, data: '2026-10-10', valor: '-5000.00', motivo: 'Transferências entre contas', descricao: 'Para Inter', contraparte: '', rotulo: 'x', banco: 'mercadopago', transferencia: true },
    ]
    expect(filtrarLinhas(linhas).map((t) => t.id)).toEqual([1, 2])
    expect(filtrarLinhas(linhas, { comTransferencias: true }).map((t) => t.id)).toEqual([1, 2, 3])
    expect(filtrarLinhas(linhas, { sentido: 'saida' }).map((t) => t.id)).toEqual([1])
    expect(filtrarLinhas(linhas, { motivo: 'Receitas' }).map((t) => t.id)).toEqual([2])
    expect(filtrarLinhas(linhas, { texto: 'jose' }).map((t) => t.id)).toEqual([1])
    expect(linhasDoDia(linhas, '2026-10-10').map((t) => t.id)).toEqual([3])
  })
})
