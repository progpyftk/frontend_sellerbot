// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const notify = vi.fn()
const asked = []
vi.mock('quasar', () => ({ copyToClipboard: vi.fn(async () => {}), useQuasar: () => ({ notify, screen: { lt: {} },
  dialog: options => { asked.push(options); return { onOk: fn => fn() } } }) }))
vi.mock('src/services/KrivusService', () => ({ default: { getAccesses: vi.fn(), createAccess: vi.fn(), updateAccess: vi.fn(), resetAccessPassword: vi.fn(), linkAccess: vi.fn() } }))
import api from 'src/services/KrivusService'
import KrivusAccesses from 'src/components/krivus/KrivusAccesses.vue'

const areas = [{ id: 'vendas', nome: 'Vendas', ajuda: '', padrao: 'consulta' }, { id: 'fiscal', nome: 'Fiscal', ajuda: '', padrao: 'oculto' }]
const contas = [
  { canal: 'ml', id: 7, nome: 'GRAMPOFIX', dono: 'grampofix', do_cliente: true },
  { canal: 'ml', id: 2, nome: 'MOGIVITTA', dono: 'admin', do_cliente: false },
]
const access = { id: 1, username: 'maria', email: 'm@x.com', ativo: true, areas: { vendas: 'consulta', fiscal: 'oculto' }, contas: [{ canal: 'ml', id: 7, propria: false }] }
const slot = { template: '<div><slot /></div>' }
const input = { props: ['modelValue', 'label'], emits: ['update:modelValue'], template: '<input :data-label="label" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' }
async function open(acessos = [access]) {
  api.getAccesses.mockResolvedValue({ data: { areas, contas, acessos, sem_limite: [{ id: 4, username: 'grampofix', email: '' }] } })
  const wrapper = mount(KrivusAccesses, { props: { client: { slug: 'acme', nome: 'Acme' } }, global: { directives: { closePopup: {} }, stubs: {
    'q-icon': true, 'q-linear-progress': true, 'q-card': slot, 'q-card-actions': slot, 'q-input': input, 'q-select': true,
    'q-dialog': { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' },
    'q-form': { emits: ['submit'], template: '<form @submit.prevent="$emit(\'submit\')"><slot /></form>' },
    'q-btn': { props: ['label'], emits: ['click'], template: '<button type="button" @click="$emit(\'click\')">{{ label }}</button>' },
    'q-checkbox': { props: ['modelValue', 'val', 'label', 'disable'], template: '<i class="check" :data-val="val" :data-on="modelValue.includes(val)" :data-locked="disable">{{ label }}</i>' },
    'q-btn-toggle': { props: ['modelValue'], emits: ['update:modelValue'], template: '<b class="toggle" @click="$emit(\'update:modelValue\', \'edicao\')">{{ modelValue }}</b>' },
  } } })
  await flushPromises()
  return wrapper
}
const button = (w, text) => w.findAll('button').find(b => b.text() === text)

beforeEach(() => { vi.clearAllMocks(); asked.length = 0 })

describe('acessos do cliente', () => {
  it('mostra o que cada login enxerga', async () => {
    const text = (await open()).text()
    for (const part of ['maria', 'Ativo', 'GRAMPOFIX', 'Vendas', 'Ainda não entrou']) expect(text).toContain(part)
    expect(text).not.toContain('MOGIVITTA')
  })
  it('novo acesso sugere só as contas do cliente e mostra a senha uma vez', async () => {
    const wrapper = await open([])
    await button(wrapper, 'Novo acesso').trigger('click')
    expect(wrapper.findAll('.check').map(c => [c.text(), c.attributes('data-on')])).toEqual([['GRAMPOFIX · Mercado Livre', 'true']])
    await wrapper.find('[data-label="Usuário"]').setValue('joao')
    await wrapper.find('[data-label="E-mail"]').setValue(' j@x.com ')
    api.createAccess.mockResolvedValue({ data: { ...access, username: 'joao', senha: 'Abc123' } })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.createAccess).toHaveBeenCalledWith('acme', { username: 'joao', email: 'j@x.com', areas: { vendas: 'consulta', fiscal: 'oculto' }, contas: [{ canal: 'ml', id: 7 }] })
    expect(wrapper.find('pre').text()).toContain('Senha: Abc123')
    await button(wrapper, 'Já guardei').trigger('click')
    expect(wrapper.text()).not.toContain('Abc123')
  })
  it('muda área e mantém marcada a conta do próprio login', async () => {
    const wrapper = await open([{ ...access, contas: [{ canal: 'ml', id: 2, propria: true }] }])
    await button(wrapper, 'Contas e áreas').trigger('click')
    const own = wrapper.findAll('.check').find(c => c.attributes('data-val') === 'ml:2')
    expect([own.attributes('data-on'), own.attributes('data-locked')]).toEqual(['true', 'true'])
    await wrapper.findAll('.toggle')[1].trigger('click')
    api.updateAccess.mockResolvedValue({ data: access })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.updateAccess).toHaveBeenCalledWith('acme', 1, { areas: { vendas: 'consulta', fiscal: 'edicao' }, contas: [{ canal: 'ml', id: 2 }] })
  })
  it('bloquear e trocar a senha pedem confirmação', async () => {
    const wrapper = await open()
    api.updateAccess.mockResolvedValue({ data: access })
    await button(wrapper, 'Bloquear').trigger('click')
    await flushPromises()
    expect(api.updateAccess).toHaveBeenCalledWith('acme', 1, { ativo: false })
    api.resetAccessPassword.mockResolvedValue({ data: { senha: 'Nova9' } })
    await button(wrapper, 'Nova senha').trigger('click')
    await flushPromises()
    expect(wrapper.find('pre').text()).toContain('Nova9')
    expect(asked).toHaveLength(2)
  })
  it('erro do servidor aparece no formulário', async () => {
    const wrapper = await open([])
    await button(wrapper, 'Novo acesso').trigger('click')
    api.createAccess.mockRejectedValue({ response: { data: { username: ['Este nome de usuário já está em uso.'] } } })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('já está em uso')
  })
})
