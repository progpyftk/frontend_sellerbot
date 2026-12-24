// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const guards = []
let answer = 'onCancel'
vi.mock('vue-router', () => ({ onBeforeRouteLeave: fn => guards.push(fn), onBeforeRouteUpdate: () => {} }))
vi.mock('quasar', () => ({ useQuasar: () => ({ notify: vi.fn(), dialog: () => {
  const chain = {}
  for (const name of ['onOk', 'onCancel', 'onDismiss']) chain[name] = fn => { if (name === answer) fn(); return chain }
  return chain
} }) }))
vi.mock('src/services/KrivusService', () => ({ default: { updateClient: vi.fn() } }))
import api from 'src/services/KrivusService'
import KrivusRegistration from 'src/components/krivus/KrivusRegistration.vue'
import { missingFor } from 'src/components/krivus/registration'

const client = { slug: 'acme', nome: 'Acme', cnpj: '', contato_nome: 'Bia', contato_email: 'bia@acme.com' }
const mountForm = () => mount(KrivusRegistration, { props: { client }, global: { stubs: {
  KrivusClientLogo: true, 'q-icon': true,
  'q-form': { emits: ['submit'], template: '<form @submit.prevent="$emit(\'submit\')"><slot /></form>' },
  'q-btn': { props: ['label'], emits: ['click'], template: '<button type="button" @click="$emit(\'click\')">{{ label }}</button>' },
  'q-input': { props: ['modelValue', 'label'], emits: ['update:modelValue'], template: '<input :data-label="label" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' },
} } })
const input = (w, label) => w.find(`[data-label="${label}"]`)

beforeEach(() => { vi.clearAllMocks(); guards.length = 0; api.updateClient.mockResolvedValue({ data: {} }) })

describe('cadastro do cliente', () => {
  it('diz o que falta para contrato e para faturamento', () => {
    const base = { razao_social: 'A', cnpj: '1', endereco: 'R' }
    expect(missingFor('contrato', base)).toEqual(['representante legal'])
    expect(missingFor('faturamento', { ...base, financeiro_email: 'x' })).toEqual([])
    expect(missingFor('faturamento', { cnpj: ' ' })).toHaveLength(4)
  })
  it('envia só o que mudou, sem espaços sobrando', async () => {
    const wrapper = mountForm()
    await input(wrapper, 'Razão social').setValue(' Acme Ltda ')
    await wrapper.findAll('button').find(b => b.text() === 'Usar o contato principal').trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(api.updateClient).toHaveBeenCalledWith('acme', { razao_social: 'Acme Ltda', financeiro_nome: 'Bia', financeiro_email: 'bia@acme.com' })
    expect(wrapper.emitted('refresh')).toHaveLength(1)
  })
  it('atualizar o cliente não apaga o que está sendo digitado', async () => {
    const wrapper = mountForm()
    await input(wrapper, 'Razão social').setValue('Acme Ltda')
    await wrapper.setProps({ client: { ...client, endereco: 'Rua B', logo_atualizado_em: 'x' } })
    expect(input(wrapper, 'Razão social').element.value).toBe('Acme Ltda')
    expect(input(wrapper, 'Endereço completo').element.value).toBe('Rua B')
  })
  it('confirma antes de sair com alterações', async () => {
    const wrapper = mountForm()
    expect(guards[0]()).toBe(true)
    await input(wrapper, 'Razão social').setValue('Acme Ltda')
    answer = 'onCancel'
    expect(await guards[0]()).toBe(false)
    answer = 'onOk'
    expect(await guards[0]()).toBe(true)
  })
})
