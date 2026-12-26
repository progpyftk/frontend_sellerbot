// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const notify = vi.fn()
const asked = []
const user = { nivel: 'master' }
vi.mock('quasar', () => ({ copyToClipboard: vi.fn(async () => {}), useQuasar: () => ({ notify, screen: { lt: {} },
  dialog: options => { asked.push(options); return { onOk: fn => fn() } } }) }))
vi.mock('src/stores/store', () => ({ useStore: () => ({ currentUser: user }) }))
vi.mock('src/services/AcessosService', () => ({ default: { listar: vi.fn(), criar: vi.fn(), mudar: vi.fn(), novaSenha: vi.fn() } }))
import AcessosPage from 'src/pages/AcessosPage.vue'
import api from 'src/services/AcessosService'
import { limiteDoExtra } from 'src/utils/acessosExtra'

const areas = [
  { id: 'vendas', nome: 'Vendas', ajuda: '', padrao: 'consulta', empresa_toda: false },
  { id: 'fiscal', nome: 'Fiscal', ajuda: '', padrao: 'oculto', empresa_toda: true },
  { id: 'contas', nome: 'Contas', ajuda: '', padrao: 'oculto', empresa_toda: false },
]
const login = extra => ({ id: 1, username: 'maria', email: 'm@x.com', ativo: true, voce: false, ultimo_acesso: null, ...extra })
const extra = login({ tipo: 'extra', todas_as_contas: true, contas: [], areas: { vendas: 'consulta', fiscal: 'edicao', contas: 'oculto' } })
const cliente = { id: 5, nome: 'Dose Verde', areas: null, extras: [], login: login({ id: 2, username: 'doseverde', tipo: 'cliente' }),
  contas: [{ canal: 'ml', id: 7, nome: 'CASA' }], empresa: [{ canal: 'tiny', id: 3, nome: '12345', ligada: false }] }
const slot = { template: '<div><slot name="actions" /><slot /></div>' }
const input = { props: ['modelValue', 'label'], emits: ['update:modelValue'], template: '<input :data-label="label" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' }

async function abrir(dados = {}) {
  api.listar.mockResolvedValue({ data: { areas, clientes: [cliente], equipe: [], antigos: [], historico: [], ...dados } })
  const wrapper = mount(AcessosPage, { global: { directives: { closePopup: {} }, stubs: {
    'q-page': slot, 'q-icon': true, 'q-card': slot, 'q-card-actions': slot, 'q-input': input, 'q-select': true, SbPageHeader: slot, SbEmptyState: slot,
    'q-dialog': { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' },
    'q-form': { emits: ['submit'], template: '<form @submit.prevent="$emit(\'submit\')"><slot /></form>' },
    'q-btn': { props: ['label'], emits: ['click'], template: '<button type="button" @click="$emit(\'click\')">{{ label }}</button>' },
    'q-checkbox': { props: ['modelValue', 'val', 'label', 'disable'], emits: ['update:modelValue'],
      template: '<i class="check" :data-on="Array.isArray(modelValue) ? modelValue.includes(val) : modelValue" :data-locked="disable" @click="$emit(\'update:modelValue\', Array.isArray(modelValue) ? [...modelValue, val] : !modelValue)">{{ label || $attrs[\'aria-label\'] }}</i>' },
    'q-btn-toggle': { props: ['modelValue'], emits: ['update:modelValue'], template: '<b class="toggle" @click="$emit(\'update:modelValue\', \'edicao\')">{{ modelValue }}</b>' },
  } } })
  await flushPromises()
  return wrapper
}
const botao = (w, texto) => w.findAll('button').find(b => b.text() === texto)
const caixa = (w, texto) => w.findAll('.check').find(c => c.text().startsWith(texto))

beforeEach(() => { vi.clearAllMocks(); asked.length = 0; user.nivel = 'master' })

describe('usuários e acessos', () => {
  it('master vê equipe, clientes, contas e histórico', async () => {
    const equipe = [login({ tipo: 'equipe', username: 'analista1', clientes: [5], areas: extra.areas })]
    const historico = [{ id: 1, quando: '2026-12-26T12:00:00Z', autor: 'master', login: 'maria', mudancas: ['Bloqueado'] }]
    const texto = (await abrir({ equipe, historico })).text()
    for (const parte of ['analista1', 'Equipe', 'Dose Verde', 'CASA (Mercado Livre)', '12345 (Tiny, desligada)', 'Todas, com edição', 'por master', 'Bloqueado'])
      expect(texto).toContain(parte)
  })
  it('cliente cria o usuário extra e vê a senha uma vez', async () => {
    user.nivel = null
    const wrapper = await abrir()
    expect(botao(wrapper, 'Usuário da equipe')).toBeUndefined()
    expect(wrapper.text()).not.toContain('doseverde')
    await botao(wrapper, 'Criar usuário extra').trigger('click')
    await wrapper.find('[data-label="Usuário"]').setValue('joao')
    await wrapper.find('[data-label="E-mail"]').setValue(' j@x.com ')
    await caixa(wrapper, 'Fiscal').trigger('click')
    api.criar.mockResolvedValue({ data: { ...extra, username: 'joao', senha: 'Abc123' } })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.criar).toHaveBeenCalledWith({ tipo: 'extra', username: 'joao', email: 'j@x.com', cliente: 5, todas_as_contas: true, contas: [],
      areas: { vendas: 'consulta', fiscal: 'consulta', contas: 'oculto' } })
    expect(wrapper.find('pre').text()).toContain('Senha: Abc123')
    await botao(wrapper, 'Já guardei').trigger('click')
    expect(wrapper.text()).not.toContain('Abc123')
  })
  it('com contas escolhidas, os dados da empresa toda ficam travados', async () => {
    const wrapper = await abrir({ clientes: [{ ...cliente, extras: [extra] }] })
    expect(botao(wrapper, 'Criar usuário extra')).toBeUndefined()
    await wrapper.findAll('button').filter(b => b.text() === 'O que enxerga')[1].trigger('click')
    await caixa(wrapper, 'Todas as contas').trigger('click')
    await caixa(wrapper, 'CASA').trigger('click')
    expect([caixa(wrapper, 'Fiscal').attributes('data-on'), caixa(wrapper, 'Fiscal').attributes('data-locked')]).toEqual(['false', 'true'])
    api.mudar.mockResolvedValue({ data: extra })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.mudar).toHaveBeenCalledWith(1, { areas: { vendas: 'consulta', fiscal: 'oculto', contas: 'oculto' }, todas_as_contas: false, contas: [{ canal: 'ml', id: 7 }] })
  })
  it('bloquear e trocar a senha pedem confirmação', async () => {
    const wrapper = await abrir()
    api.mudar.mockResolvedValue({ data: {} })
    await botao(wrapper, 'Bloquear').trigger('click')
    await flushPromises()
    expect(api.mudar).toHaveBeenCalledWith(2, { ativo: false })
    api.novaSenha.mockResolvedValue({ data: { senha: 'Nova9' } })
    await botao(wrapper, 'Nova senha').trigger('click')
    await flushPromises()
    expect(wrapper.find('pre').text()).toContain('Nova9')
    expect(asked).toHaveLength(2)
  })
  it('erro do servidor aparece no formulário', async () => {
    const wrapper = await abrir()
    await botao(wrapper, 'Criar usuário extra').trigger('click')
    api.criar.mockRejectedValue({ response: { data: { detail: ['Este cliente já tem um usuário extra ativo.'] } } })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('já tem um usuário extra')
  })
  it('o limite do extra acompanha o do cliente', () => {
    expect(limiteDoExtra(areas, null, true)).toEqual({ vendas: 'edicao', fiscal: 'edicao', contas: 'edicao' })
    expect(limiteDoExtra(areas, { vendas: 'consulta', fiscal: 'edicao', contas: 'edicao' }, false)).toEqual({ vendas: 'consulta', fiscal: 'oculto', contas: 'consulta' })
  })
})
