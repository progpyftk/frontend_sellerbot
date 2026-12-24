// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const notify = vi.fn()
vi.mock('quasar', () => ({ useQuasar: () => ({ notify, screen: { lt: { sm: false } }, dialog: () => ({ onOk: fn => fn() }) }) }))
vi.mock('src/services/KrivusService', () => ({ default: {
  getProcedures: vi.fn(), getTrainings: vi.fn(), getTemplates: vi.fn(), applyProcedures: vi.fn(), createTrainings: vi.fn(),
  saveTrainingEvidence: vi.fn(), cancelTraining: vi.fn(), getDocumentVersions: vi.fn(), updateDocument: vi.fn(),
  createDocument: vi.fn(), downloadDocumentPdf: vi.fn(),
} }))
vi.mock('src/components/krivus/TipTapEditor.vue', () => ({
  default: { template: '<div />' }, confirmDiscard: (q, dirty, go) => go(), documentText: c => c?.text || '', reviewHint: () => '',
}))

import api from 'src/services/KrivusService'
import KrivusProcedures from 'src/components/krivus/KrivusProcedures.vue'
import KrivusTraining from 'src/components/krivus/KrivusTraining.vue'
import KrivusCertificateDialog from 'src/components/krivus/KrivusCertificateDialog.vue'
import KrivusDocumentDialog from 'src/components/krivus/KrivusDocumentDialog.vue'
import KrivusVersions from 'src/components/krivus/KrivusVersions.vue'
import { applySummary, byTrack, duration, hoursToMinutes } from 'src/components/krivus/training'
import { buildWizardFields, documentTypes } from 'src/utils/krivusVariables'

const client = { slug: 'acme', nome: 'Acme' }
const slot = { template: '<div><slot /></div>' }
const button = { props: ['label', 'disable'], emits: ['click'], template: '<button :disabled="disable" @click="$emit(\'click\')">{{ label }}<slot /></button>' }
const field = { props: ['modelValue', 'label'], emits: ['update:modelValue'], template: '<input :data-label="label" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' }
const stubs = {
  'q-dialog': { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' }, 'q-card': slot, 'q-card-section': slot, 'q-card-actions': slot,
  'q-form': { emits: ['submit'], template: '<form @submit.prevent="$emit(\'submit\')"><slot /></form>' },
  'q-btn': button, 'q-input': field, 'q-select': true, 'q-file': true, 'q-checkbox': true, 'q-icon': true, 'q-tooltip': true,
  'q-space': true, 'q-menu': true, 'q-list': slot, 'q-item': slot, 'q-item-section': slot, 'q-linear-progress': true, 'q-spinner': true,
}
const global = { stubs, directives: { 'close-popup': {} }, mocks: { $q: { screen: { lt: { sm: false } } } } }
const byText = (wrapper, text) => wrapper.findAll('button').find(b => b.text() === text)

const rows = [
  { template: 1, codigo: 'OP-01', nome: 'Endereçamento', trilha: 'operacional', trilha_label: 'Operacional', versao_biblioteca: 2,
    documento: { id: 7, titulo: 'OP-01', status: 'finalizado', versao: 1, desatualizado: true, no_portal: false } },
  { template: 2, codigo: 'OP-02', nome: 'Picking', trilha: 'operacional', trilha_label: 'Operacional', versao_biblioteca: 1, documento: null },
  { template: 3, codigo: 'AN-01', nome: 'Monitoramento', trilha: 'analistas', trilha_label: 'Analistas', versao_biblioteca: 1, documento: null },
]

beforeEach(() => {
  vi.clearAllMocks()
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  api.getTemplates.mockResolvedValue({ data: [
    { tipo: 'pop', codigo: 'OP-01', variables: ['cliente', 'horario_corte'] },
    { tipo: 'pop', codigo: 'OP-02', variables: ['sistema_gestao'] },
    { tipo: 'pop', codigo: 'AN-01', variables: ['limite_tacos'] },
  ] })
  api.applyProcedures.mockResolvedValue({ data: { criados: ['OP-02'], atualizados: [], mantidos: [] } })
  api.downloadDocumentPdf.mockResolvedValue({ data: new Blob() })
})

describe('regras de treinamento', () => {
  it('converte a carga horária e recusa entradas inválidas', () => {
    expect(hoursToMinutes('1,5')).toBe(90)
    expect(hoursToMinutes('0.25')).toBe(15)
    for (const bad of ['', '0', 'abc', '-1', '201', null]) expect(hoursToMinutes(bad)).toBeNull()
    expect([duration(45), duration(60), duration(65)]).toEqual(['45 min', '1h', '1h05'])
  })
  it('agrupa por trilha na ordem recebida e resume o resultado', () => {
    expect(byTrack(rows).map(t => [t.label, t.items.length])).toEqual([['Operacional', 2], ['Analistas', 1]])
    expect(applySummary({ criados: ['a', 'b'], atualizados: ['c'] })).toContain('2 rascunhos criados e 1 versão nova aberta')
    expect(applySummary({ criados: [], atualizados: [] })).toContain('Nada mudou')
  })
  it('conhece o tipo POP e não pergunta o logo', () => {
    expect(documentTypes.some(t => t.value === 'pop')).toBe(true)
    const fields = buildWizardFields(['logo_cliente', 'limite_tacos'])
    expect(fields.autoVars).toHaveLength(1)
    expect(fields.docFields[0].label).toBe('Limite de TACOS')
  })
})

describe('aplicar procedimentos', () => {
  const open = () => mount(KrivusProcedures, { props: { client, rows }, global })
  it('por padrão cria só o que falta e pede só os campos usados', async () => {
    const wrapper = open()
    await byText(wrapper, 'Aplicar procedimentos').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('input').map(i => i.attributes('data-label'))).toEqual(['Sistema de gestão', 'Limite de TACOS'])
    await wrapper.findAll('input')[0].setValue(' Tiny ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.applyProcedures).toHaveBeenCalledWith('acme', { codigos: ['OP-02', 'AN-01'], variables: { sistema_gestao: 'Tiny' }, atualizar: false })
    expect(wrapper.emitted('refresh')).toHaveLength(1)
  })
  it('atualizar é escolha própria e avisa que as adaptações saem do texto', async () => {
    const wrapper = open()
    await wrapper.find('button.late').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('ficam só na versão anterior')
    await wrapper.find('form').trigger('submit')
    expect(api.applyProcedures.mock.calls[0][1]).toMatchObject({ codigos: ['OP-01'], atualizar: true })
  })
})

describe('termos', () => {
  it('só oferece procedimento finalizado e em uso', async () => {
    api.getProcedures.mockResolvedValue({ data: rows })
    api.getTrainings.mockResolvedValue({ data: [] })
    const doc = { tipo: 'pop', status: 'finalizado', arquivado: false, titulo: 'A' }
    const wrapper = mount(KrivusTraining, { props: { client, documents: [
      { ...doc, id: 1 }, { ...doc, id: 2, arquivado: true }, { ...doc, id: 3, status: 'rascunho' }, { ...doc, id: 4, tipo: 'contrato' },
    ] }, global: { ...global, mocks: { $route: { query: {} } }, stubs: { ...stubs, KrivusCertificates: true, KrivusProcedures: true, 'router-link': true } } })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'KrivusCertificates' }).props('options').map(d => d.id)).toEqual([1])
  })
  it('emite um termo por pessoa com a carga em minutos', async () => {
    api.createTrainings.mockResolvedValue({ data: [] })
    const wrapper = mount(KrivusCertificateDialog, { props: { client, options: [{ id: 1, titulo: 'A', versao: 1 }, { id: 2, titulo: 'B', versao: 1 }] }, global })
    wrapper.vm.open('issue', {}, { instrutor: 'Bia' })
    await flushPromises()
    await byText(wrapper, 'Marcar todos').trigger('click')
    const set = (label, value) => wrapper.find(`[data-label="${label}"]`).setValue(value)
    await set('Nome completo', ' Ana ')
    await set('Função', 'Estoque')
    await set('Carga horária (horas)', '1,5')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.createTrainings.mock.calls[0][1]).toMatchObject({
      documentos: [1, 2], colaboradores: [{ colaborador: 'Ana', funcao: 'Estoque' }], carga_horaria_minutos: 90, instrutor: 'Bia' })
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })
  it('mantém o diálogo aberto com o erro do servidor', async () => {
    api.cancelTraining.mockRejectedValue({ response: { data: ['Este termo foi cancelado.'] } })
    const wrapper = mount(KrivusCertificateDialog, { props: { client }, global })
    wrapper.vm.open('cancel', { id: 9, codigo: 'TC-00009', colaborador: 'Ana' })
    await flushPromises()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Este termo foi cancelado.')
    expect(wrapper.emitted('saved')).toBeUndefined()
  })
})

describe('versões', () => {
  it('ordena da mais nova para a mais antiga', async () => {
    const wrapper = mount(KrivusVersions, { global })
    await wrapper.vm.open('OP-01', () => Promise.resolve({ data: [{ versao: 1 }, { versao: 2, alteracao: 'Novo corte' }] }))
    expect(wrapper.findAll('li').map(li => li.find('strong').text())).toEqual(['Versão 2', 'Versão 1'])
    expect(wrapper.text()).toContain('Novo corte')
  })
  it('exige o motivo para finalizar a revisão de um procedimento', async () => {
    api.createDocument.mockResolvedValue({ data: {} })
    const wrapper = mount(KrivusDocumentDialog, { props: { client }, global })
    wrapper.vm.open({ id: 5, titulo: 'OP-01', tipo: 'pop', fase: 'acompanhamento', status: 'finalizado', versao: 1, alteracao: '', content: { text: 'x' } })
    await flushPromises()
    await byText(wrapper, 'Nova revisão').trigger('click')
    expect(byText(wrapper, 'Finalizar').attributes('disabled')).toBeDefined()
    expect(byText(wrapper, 'Salvar rascunho').attributes('disabled')).toBeUndefined()
    await wrapper.find('[data-label="O que mudou nesta versão"]').setValue('Novo corte')
    await byText(wrapper, 'Finalizar').trigger('click')
    await flushPromises()
    expect(api.createDocument.mock.calls[0][1]).toMatchObject({ revisao_de: 5, alteracao: 'Novo corte', status: 'finalizado' })
  })
})
