// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('quasar', () => ({ useQuasar: () => ({ notify: vi.fn() }) }))
vi.mock('src/services/KrivusService', () => ({ default: {
  signDocument: vi.fn(), adjustContract: vi.fn(), updateClient: vi.fn(), getContractIpca: vi.fn(),
} }))
import api from 'src/services/KrivusService'
import KrivusContractDialog from 'src/components/krivus/KrivusContractDialog.vue'
import { adjusted, feeFor, monthLabel, readPercent } from 'src/components/krivus/contract'

const contract = (historico = []) => ({ mensalidade: { inicial: '5000.00', atual: '5000.00' }, historico, proximo_reajuste: '2027-02-01' })
const changes = [{ id: 1, vigente_desde: '2027-02-01', valor: '5200.00' }, { id: 2, vigente_desde: '2027-06-01', valor: '6000.00', documento: 9 }]
const client = { slug: 'acme', nome: 'Acme', mensalidade: '5000.00', dia_vencimento: 7, data_inicio: '2026-02-01', data_fim: null }
const slot = { template: '<div><slot /></div>' }
const field = { props: ['modelValue', 'label', 'disable'], emits: ['update:modelValue'], template: '<input :disabled="disable" :data-label="label" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' }
const global = { directives: { 'close-popup': {} }, mocks: { $q: { screen: { lt: { sm: false } } } }, stubs: {
  'q-dialog': { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' }, 'q-card': slot, 'q-card-actions': slot,
  'q-form': { emits: ['submit'], template: '<form @submit.prevent="$emit(\'submit\')"><slot /></form>' },
  'q-btn': true, 'q-input': field, 'q-checkbox': true, 'q-icon': true,
} }
async function open(kind, target, history) {
  const wrapper = mount(KrivusContractDialog, { props: { client, contract: contract(history) }, global })
  wrapper.vm.open(kind, target)
  await flushPromises()
  const set = (label, value) => wrapper.find(`[data-label="${label}"]`).setValue(value)
  const submit = async () => { await wrapper.find('form').trigger('submit'); await flushPromises() }
  return { wrapper, set, submit }
}

beforeEach(() => {
  vi.clearAllMocks()
  for (const fn of Object.values(api)) fn.mockResolvedValue({ data: {} })
})

describe('regras do contrato', () => {
  it('usa o valor em vigor em cada mês', () => {
    expect(['2027-01', '2027-02', '2027-05', '2027-06'].map(m => feeFor(contract(changes), m))).toEqual([5000, 5200, 5200, 6000])
  })
  it('valida o percentual e arredonda o centavo para cima no meio', () => {
    expect(readPercent('4,12%')).toBe(4.12)
    for (const bad of ['', '0', '101', '1,234', 'x']) expect(readPercent(bad)).toBeNull()
    expect(adjusted(5000, 4.12)).toBe(5206)
    expect(adjusted(0.5, 1)).toBe(0.51)
    expect(monthLabel('2027-02-01')).toBe('02/2027')
  })
})

describe('diálogo do contrato', () => {
  it('assina o aditivo com o valor sugerido pelo texto', async () => {
    const { set, submit } = await open('sign', { id: 9, tipo: 'aditivo', sugestao: { nova_mensalidade: '6000.00', vigente_desde: '2027-06-01' } })
    await set('Data da assinatura', '2026-12-20')
    await set('Prova da assinatura', ' Gov.br ')
    await submit()
    expect(api.signDocument).toHaveBeenCalledWith('acme', 9, { assinado_em: '2026-12-20', evidencia: 'Gov.br', nova_mensalidade: '6000.00', vigente_desde: '2027-06-01' })
  })
  it('corrigir a assinatura não repete a mudança de valor', async () => {
    const { submit } = await open('sign', { id: 9, tipo: 'aditivo', assinado_em: '2026-12-20', assinatura_evidencia: 'x' }, changes)
    await submit()
    expect(api.signDocument.mock.calls[0][2]).toEqual({ assinado_em: '2026-12-20', evidencia: 'x' })
  })
  it('sugere o IPCA e mostra o novo valor antes de salvar', async () => {
    api.getContractIpca.mockResolvedValue({ data: { percentual: '4.12' } })
    const { wrapper, submit } = await open('adjust')
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('R$ 5.206,00')
    await submit()
    expect(api.adjustContract).toHaveBeenCalledWith('acme', { percentual: '4.12', vigente_desde: '2027-02-01' })
  })
  it('sem IPCA publicado pede o percentual', async () => {
    api.getContractIpca.mockResolvedValue({ data: { percentual: null } })
    const { wrapper } = await open('adjust')
    expect(wrapper.text()).toContain('ainda não foi publicado')
    expect(wrapper.find('[data-label="Percentual"]').element.value).toBe('')
  })
  it('com histórico, a mensalidade fica travada e não é enviada', async () => {
    const { wrapper, submit } = await open('terms', undefined, changes)
    expect(wrapper.find('[data-label="Mensalidade em vigor"]').attributes('disabled')).toBeDefined()
    await submit()
    expect(api.updateClient.mock.calls[0][1]).toEqual({ data_inicio: '2026-02-01', data_fim: null, dia_vencimento: 7 })
  })
})
