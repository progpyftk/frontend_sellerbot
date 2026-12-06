import { describe, expect, it } from 'vitest'

import {
  abaixoDoMinimo,
  cenarioEscolhido,
  cenariosDisponiveis,
  custosParaAgenda,
  diasComEvento,
  numeroDigitado,
  previsaoDosInvestimentos,
  rotuloMes,
  seriesDiarias,
  seriesMensais,
  situacaoDaMargem,
  situacaoDoAlerta,
  textoDaDivisao,
  textoDoDia,
  validarDiaVencimento,
  validarInvestimento,
} from 'src/utils/projecaoCaixa'

// Payload no formato de `GET /api/financeiro/projecao-caixa/` (FIN-60), reduzido ao que a tela lê.
const PAYLOAD = {
  hoje: '2026-12-06',
  ate: '2028-06-30',
  politica: { saldo_minimo: '25000.00', pct_reserva: '50.00', meta_mc: '25.00', limite_divisao_igual: '15000.00' },
  cenarios: {
    meta: {
      mc: '25.00',
      diario: [
        { data: '2026-12-07', saldo: '40000.00', eventos: [] },
        { data: '2026-12-10', saldo: '30000.00', eventos: ['Aluguel 5000.00'] },
      ],
      mensal: [
        { mes: '2026-12', saldo_fim: '31000.00', investimentos: [] },
        { mes: '2027-01', saldo_fim: '28000.00', investimentos: [{ id: 7, nome: 'Máquina', valor: '9000.00', compra_em: '2027-02-01' }] },
      ],
      investimentos_sem_data: [{ id: 8, nome: 'Galpão', valor: '90000.00' }],
    },
    realizado: {
      mc: '18.00',
      diario: [
        { data: '2026-12-07', saldo: '39000.00', eventos: [] },
        { data: '2026-12-10', saldo: '24000.00', eventos: [] },
      ],
      mensal: [
        { mes: '2026-12', saldo_fim: '22000.00', investimentos: [] },
        { mes: '2027-01', saldo_fim: '15000.00', investimentos: [] },
      ],
      investimentos_sem_data: [],
    },
  },
}

describe('cenários', () => {
  it('lista os cenários que vieram, na ordem meta → realizado', () => {
    expect(cenariosDisponiveis(PAYLOAD).map((c) => c.id)).toEqual(['meta', 'realizado'])
    expect(cenariosDisponiveis({ cenarios: { meta: {} } }).map((c) => c.id)).toEqual(['meta'])
    expect(cenariosDisponiveis({})).toEqual([])
  })

  it('sem o cenário pedido, cai no primeiro que existe — e nunca inventa um', () => {
    expect(cenarioEscolhido(PAYLOAD, 'realizado').mc).toBe('18.00')
    expect(cenarioEscolhido({ cenarios: { meta: { mc: '25' } } }, 'realizado').id).toBe('meta')
    expect(cenarioEscolhido({}, 'meta')).toBeNull()
  })
})

describe('alerta', () => {
  it('sem alerta é verde', () => {
    expect(situacaoDoAlerta(null)).toMatchObject({ nivel: 'ok', variante: 'green' })
  })

  it('até 30 dias é crítico (vermelho); depois, atenção (âmbar)', () => {
    expect(situacaoDoAlerta({ data: '2026-12-10', dias: 4, cenario: 'realizado' })).toMatchObject({
      nivel: 'critico',
      variante: 'red',
      titulo: 'Saldo abaixo do mínimo em 4 dias',
      texto: '10/12/2026 · cenário Realizado',
    })
    expect(situacaoDoAlerta({ data: '2027-02-10', dias: 66 }).variante).toBe('amber')
    expect(situacaoDoAlerta({ data: '2026-12-07', dias: 1 }).titulo).toBe('Saldo abaixo do mínimo em 1 dia')
  })
})

describe('séries do gráfico', () => {
  it('diária: um rótulo por dia, uma série por cenário e a linha do mínimo', () => {
    const s = seriesDiarias(PAYLOAD)
    expect(s.rotulos).toEqual(['07/12', '10/12'])
    expect(s.series.map((x) => x.valores)).toEqual([[40000, 30000], [39000, 24000]])
    expect(s.minimo).toEqual([25000, 25000])
  })

  it('mensal: saldo do fim de cada mês', () => {
    const s = seriesMensais(PAYLOAD)
    expect(s.rotulos).toEqual(['dez/2026', 'jan/2027'])
    expect(s.series[1].valores).toEqual([22000, 15000])
  })

  it('payload vazio não quebra', () => {
    expect(seriesDiarias({})).toEqual({ rotulos: [], series: [], minimo: [] })
  })
})

describe('leituras', () => {
  it('agenda mostra só os dias com evento', () => {
    expect(diasComEvento(PAYLOAD.cenarios.meta).map((d) => d.data)).toEqual(['2026-12-10'])
  })

  it('abaixo do mínimo compara com a política', () => {
    expect(abaixoDoMinimo('24000.00', PAYLOAD.politica)).toBe(true)
    expect(abaixoDoMinimo('25000.00', PAYLOAD.politica)).toBe(false)
    expect(abaixoDoMinimo(null, {})).toBe(false)
  })

  it('rótulos', () => {
    expect(rotuloMes('2028-06')).toBe('jun/2028')
    expect(rotuloMes('xx')).toBe('xx')
    expect(textoDaDivisao({ modo: 'partes_iguais' })).toBe('partes iguais (3)')
    expect(textoDoDia(null)).toBe('espalhado no mês')
    expect(textoDoDia(10)).toBe('dia 10')
    expect(situacaoDaMargem({ situacao: 'abaixo' }).variante).toBe('red')
    expect(situacaoDaMargem({ situacao: null }).texto).toBe('sem venda')
  })

  it('previsão de compra: mês em que a reserva cobre o pacote, ou sem data', () => {
    const p = previsaoDosInvestimentos(PAYLOAD.cenarios.meta)
    expect(p[7]).toEqual({ compra_em: '2027-02-01', mes: '2027-01' })
    expect(p[8]).toEqual({ compra_em: null, mes: null })
  })
})

describe('o que o usuário digita', () => {
  it('moeda em pt-BR e com ponto valem o mesmo', () => {
    expect(numeroDigitado('11.674,84')).toBe(11674.84)
    expect(numeroDigitado('11674,84')).toBe(11674.84)
    expect(numeroDigitado('11674.84')).toBe(11674.84)
    expect(numeroDigitado('')).toBeNull()
    expect(numeroDigitado('abc')).toBeNull()
  })

  it('dia do vencimento: 1–31 ou vazio', () => {
    expect(validarDiaVencimento('')).toEqual({ ok: true, valor: null })
    expect(validarDiaVencimento(null)).toEqual({ ok: true, valor: null })
    expect(validarDiaVencimento('10')).toEqual({ ok: true, valor: 10 })
    expect(validarDiaVencimento('0').ok).toBe(false)
    expect(validarDiaVencimento('32').ok).toBe(false)
    expect(validarDiaVencimento('5.5').ok).toBe(false)
  })

  it('investimento precisa de nome, valor > 0 e meses inteiros ≥ 1', () => {
    expect(validarInvestimento({ nome: 'Máquina', valor: '9.000,00', meses_para_vender: 4 })).toBe('')
    expect(validarInvestimento({ nome: ' ', valor: '1', meses_para_vender: 1 })).toMatch(/nome/)
    expect(validarInvestimento({ nome: 'x', valor: '0', meses_para_vender: 1 })).toMatch(/valor/)
    expect(validarInvestimento({ nome: 'x', valor: '1', meses_para_vender: 0 })).toMatch(/Meses/)
  })
})

describe('agenda das despesas fixas', () => {
  it('usa o registro vigente (o id do PATCH) e ignora item sem valor em vigor', () => {
    const itens = [
      { nome: 'Aluguel', grupo: 'operacional', vigente: { id: 3, valor_mensal: 5000, dia_vencimento: 10 } },
      { nome: 'Antigo', grupo: 'operacional', vigente: null },
      { nome: 'Santander', grupo: 'financeiro', vigente: { id: 9, valor_mensal: 7000 } },
    ]
    expect(custosParaAgenda(itens)).toEqual([
      { id: 3, nome: 'Aluguel', grupo: 'operacional', grupo_rotulo: 'Custo fixo operacional', valor_mensal: 5000, dia_vencimento: 10 },
      { id: 9, nome: 'Santander', grupo: 'financeiro', grupo_rotulo: 'Empréstimo', valor_mensal: 7000, dia_vencimento: null },
    ])
  })
})
