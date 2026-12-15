// @vitest-environment jsdom
// INV-10: a aba "Estoque pago" abre SKUs e contas por categoria, mostra a faixa do % pago e os alertas.
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import FinanceiroEstoquePago from 'src/components/financeiro/FinanceiroEstoquePago.vue'

const servico = vi.hoisted(() => ({ getPagoAberto: vi.fn() }))
vi.mock('src/services/InventarioService', () => ({ default: servico }))

const conta = (o) => ({
  tiny: '1', historico: '', emissao: '2026-11-05', vencimento: '2026-12-27', banco_data: null, banco_conta: '',
  banco_valor: null, datas_incoerentes: false, ...o,
})
const fibra = {
  categoria: 'Fibra de coco pronta', fornecedores: 'Essenza/Naturalfibras', galpao: 4851.89, full_ml: 0,
  estoque: 4851.89, pago: 0, aberto_a_vencer: 0, aberto_vencido: 4851.89, aberto_total: 4851.89, pct_pago: 0,
  pct_pago_max: 1,
  itens: [{ sku: 'PLACA-COQUIM-20X60', nome: 'Placa Coquim', cnpj: '41641514000103', empresa: 'Dose Verde',
    bloco: 'deposito', fonte: 'manual', quantidade: 59, custo_unitario: 23.17, valor: 1367.03, pendencia: '' }],
  contas: [conta({ categoria: 'Fibra de coco pronta', fornecedor: 'ESSENZA SMART LTDA', historico: 'NF 86',
    emissao: '2026-12-08', vencimento: '2026-09-17', valor: 5812.8, situacao: 'vencido_sem_banco',
    datas_incoerentes: true })],
}
const organicos = {
  categoria: 'Orgânicos', fornecedores: 'Mogifertil', galpao: 1564.38, full_ml: 0, estoque: 1564.38, pago: 1564.38,
  aberto_a_vencer: 0, aberto_vencido: 0, aberto_total: 0, pct_pago: 1, pct_pago_max: 1, itens: [], contas: [],
}
const QUADRO = {
  data: '2026-12-14', datas: ['2026-12-14'], categorias: [fibra, organicos],
  total: { ...fibra, categoria: 'Total', estoque: 6416.27, pago: 1564.38, galpao: 6416.27, pct_pago: 0.2438,
    pct_pago_max: 1 },
  observacoes: [], fotos: [], historico: [{ data: '2026-12-14', estoque: 6416.27, pago: 1564.38,
    aberto_total: 4851.89, pct_pago: 0.2438 }],
  contas_fora_estoque: [{ categoria: 'Suportes Casa', fornecedores: 'Mogiaço, Do Nono', valor: 14744.5,
    contas: [conta({ categoria: 'Suportes Casa', fornecedor: 'DO NONO II', valor: 14744.5,
      situacao: 'pago_sem_baixa', banco_data: '2026-09-16' })] }],
  alertas: [{ nivel: 'erro', categoria: 'Fibra de coco pronta', valor: 5812.8,
    texto: 'ESSENZA SMART LTDA: vencimento 17/09/2026 antes da emissão 08/12/2026. Confira a data no Tiny.' }],
  tem_contas: true,
}

const stubs = {
  QSelect: { template: '<div />' },
  QBtn: { props: ['label'], emits: ['click'], template: '<button @click="$emit(\'click\')">{{ label }}<slot /></button>' },
  QTooltip: { template: '<span />' },
  QIcon: { template: '<i />' },
  QSpace: { template: '<span />' },
  SbKpiCard: { props: ['label', 'value', 'sub'], template: '<div class="kpi">{{ label }} {{ value }} {{ sub }}</div>' },
}

async function montar() {
  servico.getPagoAberto.mockResolvedValue({ data: QUADRO })
  const w = mount(FinanceiroEstoquePago, { global: { stubs } })
  await flushPromises()
  return w
}

describe('FinanceiroEstoquePago (INV-10)', () => {
  it('mostra a faixa do % pago e os alertas', async () => {
    const w = await montar()
    expect(w.text()).toContain('até 100,0%')
    expect(w.text()).toContain('24,4% a 100,0% do estoque')
    expect(w.text()).toContain('1 ponto para conferir')
    expect(w.text()).toContain('antes da emissão')
    expect(w.text()).toContain('Suportes Casa: contas fora do estoque')
    expect(w.text()).toContain('Paga no banco, sem baixa no Tiny')
  })

  it('clicar na categoria abre SKUs e contas', async () => {
    const w = await montar()
    const linha = w.findAll('tbody tr').find((tr) => tr.text().includes('Fibra de coco pronta'))
    await linha.trigger('click')
    const painel = w.find('.sb-detalhe')
    expect(painel.exists()).toBe(true)
    expect(painel.text()).toContain('PLACA-COQUIM-20X60')
    expect(painel.text()).toContain('Dose Verde')
    expect(painel.text()).toContain('ESSENZA SMART LTDA')
    expect(painel.text()).toContain('Vencida, sem pagamento no banco')
    expect(painel.find('.estoque-pago--incoerente').exists()).toBe(true)
  })

  it('o alerta abre a categoria; categoria sem conta diz que está tudo pago', async () => {
    const w = await montar()
    await w.findAll('button').find((b) => b.text() === 'Ver categoria').trigger('click')
    expect(w.find('.sb-detalhe').text()).toContain('PLACA-COQUIM-20X60')
    await w.find('[aria-label="Fechar detalhe"]').trigger('click')
    const linha = w.findAll('tbody tr').find((tr) => tr.text().includes('Orgânicos'))
    await linha.trigger('click')
    expect(w.find('.sb-detalhe').text()).toContain('Nenhuma conta em aberto')
  })
})
