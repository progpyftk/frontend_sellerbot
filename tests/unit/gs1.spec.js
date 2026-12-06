// @vitest-environment jsdom
/**
 * Tela EAN-GS1 (GS1-19). O que protege:
 * - o corpo do `PUT gs1/contas/<tiny_id>/` só leva segredo quando o usuário digitou (senão o backend
 *   retesta o login na GS1 a cada salvar);
 * - o erro `faltando` vira lista de campos legível e o `credencial` mostra o texto do backend;
 * - a aba Emissões manda o filtro de status como `a,b`, destaca `incerto` e `bloqueado` com os
 *   motivos, e só oferece ação onde o backend resolve (incerto, erro_tiny) — nunca para somente leitura;
 * - o item de menu e a rota existem.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
const put = vi.fn()
const post = vi.fn()
vi.mock('src/boot/axios', () => ({
  api: { get: (...a) => get(...a), put: (...a) => put(...a), post: (...a) => post(...a) },
}))
const notify = vi.fn()
const dialog = vi.fn()
vi.mock('quasar', async (importOriginal) => {
  const original = await importOriginal()
  return { ...original, useQuasar: () => ({ notify, dialog }) }
})

import Gs1Emissoes from 'src/components/gs1/Gs1Emissoes.vue'
import { corpoDoPut, formularioDaConta, mensagemErroConta, resumoContagem } from 'src/utils/gs1'

const CONTA = {
  tiny_id: 7, cnpj: '12345678000190', configurada: true, client_id: 'cid', username: 'u',
  tem_client_secret: true, tem_password: true, ambiente: 'prod', cad: 'B07892', marca: 'Dose Verde',
  uf: 'SP', gpc_padrao: '', emissao_automatica: true, limite_diario: 20,
  contagem: { gravado_tiny: 3, bloqueado: 2, incerto: 1, emitido: 0 },
}

describe('utils GS1', () => {
  it('não manda segredo vazio no PUT e normaliza a UF', () => {
    const form = formularioDaConta(CONTA)
    expect(form.client_secret).toBe('')
    form.uf = 'sp '
    const corpo = corpoDoPut(form)
    expect(corpo).not.toHaveProperty('client_secret')
    expect(corpo).not.toHaveProperty('password')
    expect(corpo.uf).toBe('SP')
    expect(corpo.limite_diario).toBe(20)

    form.password = ' nova '
    expect(corpoDoPut(form).password).toBe('nova')
  })

  it('traduz os erros do PUT', () => {
    expect(mensagemErroConta({ response: { data: { faltando: ['marca', 'client_secret'] } } }))
      .toBe('Preencha: Marca, Client secret.')
    expect(mensagemErroConta({ response: { data: { credencial: ['A GS1 recusou o login.'] } } }))
      .toBe('A GS1 recusou o login.')
  })

  it('resume só os status com emissão, pendências primeiro', () => {
    expect(resumoContagem(CONTA.contagem).map((s) => [s.id, s.total]))
      .toEqual([['incerto', 1], ['bloqueado', 2], ['gravado_tiny', 3]])
  })
})

const EMISSOES = [
  { id: 1, sku: 'A1', descricao: 'Substrato', gtin: '', status: 'incerto', status_rotulo: 'Resultado incerto — conferir na GS1',
    motivos: ['sem resposta da GS1 (Timeout); pode ter cadastrado'], avisos: [], duplicados: [], atualizado_em: '2026-12-06T10:00:00Z' },
  { id: 2, sku: 'B2', descricao: 'Vaso', gtin: '', status: 'bloqueado', status_rotulo: 'Pendente — dados impedem a emissão',
    motivos: ['sem peso líquido'], avisos: ['NCM genérico'], duplicados: [], atualizado_em: '2026-12-06T10:00:00Z' },
  { id: 3, sku: 'C3', descricao: 'Adubo', gtin: '7891234567895', status: 'erro_tiny', status_rotulo: 'Emitido, falhou ao gravar no Tiny',
    motivos: [], avisos: ['Tiny: erro'], duplicados: [], atualizado_em: '2026-12-06T10:00:00Z' },
  { id: 4, sku: 'D4', descricao: 'Pinus', gtin: '7891234567888', status: 'gravado_tiny', status_rotulo: 'Emitido e gravado no Tiny',
    motivos: [], avisos: [], duplicados: [], atualizado_em: '2026-12-06T10:00:00Z' },
]

const stubs = {
  'q-icon': true,
  'q-select': true,
  'q-btn': { template: '<button class="qbtn" @click="$emit(\'click\')">{{ label }}</button>', props: ['label'] },
}

async function montar(props = {}) {
  get.mockResolvedValue({ data: EMISSOES })
  const w = mount(Gs1Emissoes, { props: { contas: [CONTA], status: ['incerto', 'bloqueado'], ...props }, global: { stubs } })
  await flushPromises()
  return w
}

describe('Gs1Emissoes', () => {
  beforeEach(() => { get.mockReset(); post.mockReset(); notify.mockReset(); dialog.mockReset() })

  it('manda o filtro de status como lista separada por vírgula', async () => {
    await montar({ tinyId: 7 })
    expect(get).toHaveBeenCalledWith('/api/erps/gs1/emissoes/', { params: { tiny_id: 7, status: 'incerto,bloqueado' } })
  })

  it('destaca incerto e bloqueado com rótulo e motivos', async () => {
    const w = await montar()
    const linhas = w.findAll('tbody tr')
    expect(linhas[0].classes()).toContain('gs1e-linha--incerto')
    expect(linhas[1].classes()).toContain('gs1e-linha--bloqueado')
    expect(linhas[3].classes().join(' ')).not.toContain('gs1e-linha--')
    expect(linhas[0].text()).toContain('Resultado incerto — conferir na GS1')
    expect(linhas[1].text()).toContain('sem peso líquido')
    expect(linhas[1].text()).toContain('NCM genérico')
  })

  it('oferece ação só para incerto e erro no Tiny', async () => {
    const w = await montar()
    const acoes = w.findAll('tbody tr').map((l) => l.findAll('.qbtn').map((b) => b.text()))
    expect(acoes).toEqual([['Informar GTIN', 'Liberar nova tentativa'], [], ['Regravar no Tiny'], []])
  })

  it('regravar no Tiny chama o resolver com corpo vazio', async () => {
    post.mockResolvedValue({ data: {} })
    const w = await montar()
    await w.findAll('tbody tr')[2].find('.qbtn').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/api/erps/gs1/emissoes/3/resolver/', {})
  })

  it('somente leitura não vê ações', async () => {
    const w = await montar({ readOnly: true })
    expect(w.findAll('tbody .qbtn')).toHaveLength(0)
  })
})

describe('menu e rota', () => {
  it('EAN-GS1 tem item de menu e rota com aba', () => {
    const layout = readFileSync(resolve(process.cwd(), 'src/layouts/MainLayout.vue'), 'utf8')
    expect(layout).toMatch(/label: "EAN-GS1",\s+icon: "[^"]+",\s+route: "ean-gs1"/)
    const rotas = readFileSync(resolve(process.cwd(), 'src/router/routes.js'), 'utf8')
    expect(rotas).toMatch(/path: 'ean-gs1\/:aba\?',\s+name: 'ean-gs1',\s+component: \(\) => import\('pages\/EanGs1Page.vue'\)/)
  })
})
