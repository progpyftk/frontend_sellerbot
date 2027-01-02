// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { useCaixa } from 'src/components/atendimento/useCaixa'
import { listar, consultar, executar, registrarSimulacao } from 'src/services/atendimentoService'
import { podeAbrir } from 'src/utils/acessos'

vi.mock('src/services/atendimentoService', () => ({
  listar: vi.fn(), consultar: vi.fn(), executar: vi.fn(), registrarSimulacao: vi.fn(),
}))

const item = id => ({
  id, empresa: 8, canal: id, superficie: 'privada', versao: 2, acoes: ['resolver'],
  mensagens: [{ id, instante: '2027-01-01', texto: 'Mensagem ' + id }], cursor: 'anterior',
})
const page = (canais = [1, 2], cursor = null) => ({ empresa: 8, canais, cursor, count: canais.length, results: canais.map(item) })
function delayed() {
  let resolve
  const promise = new Promise(fn => { resolve = fn })
  return { promise, resolve }
}

describe('Atendimento privado', () => {
  let mounted, caixa
  beforeEach(async () => {
    vi.resetAllMocks()
    for (const key of ['localStorage', 'sessionStorage']) {
      const values = new Map()
      vi.stubGlobal(key, {
        getItem: name => values.get(name) ?? null,
        setItem: (name, value) => values.set(name, value),
      })
    }
    localStorage.setItem('currentUser', JSON.stringify({ id: 3 }))
    localStorage.setItem('accessToken', 'teste')
    sessionStorage.setItem('clienteAberto', '8')
    listar.mockResolvedValue(page())
    consultar.mockImplementation(async id => item(id))
    mounted = mount(defineComponent({ setup() { caixa = useCaixa(); return () => h('div') } }))
    await flushPromises()
  })
  afterEach(() => {
    mounted?.unmount()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  const pronta = (overrides = {}) => ({ ...item(1), minha: true, saida: { revisao: 2, controle: true }, ...overrides })
  const resposta = { acao: 'responder', texto: 'Resposta' }

  it('envia uma única operação com o canal original e revisão da conta', async () => {
    consultar.mockResolvedValue(pronta())
    await caixa.abrir(1)
    caixa.rascunho.value = resposta.texto
    const lenta = delayed()
    registrarSimulacao.mockReturnValueOnce(lenta.promise)
    const envio = caixa.operar(resposta)
    expect(await caixa.operar(resposta)).toBe(false)
    expect(registrarSimulacao).toHaveBeenCalledTimes(1)
    expect(registrarSimulacao.mock.calls[0][1]).toMatchObject({ ...resposta, canal: 1, versao: 2, revisao: 2 })
    lenta.resolve(pronta({ versao: 3 }))
    expect(await envio).toBe(true)
    expect(caixa.rascunho.value).toBe('')
  })

  it('bloqueia rascunho antigo e preserva o texto no conflito', async () => {
    consultar.mockResolvedValue(pronta())
    await caixa.abrir(1)
    caixa.rascunho.value = resposta.texto
    const corrigida = pronta({ versao: 3 })
    consultar.mockResolvedValue(corrigida)
    registrarSimulacao.mockRejectedValueOnce({ response: { status: 409, data: { atual: corrigida } } })
    expect(await caixa.operar(resposta)).toBe(false)
    expect(caixa.rascunho.value).toBe(resposta.texto)
    expect(caixa.desatualizado.value).toBe(true)
    expect(await caixa.operar(resposta)).toBe(false)
    expect(registrarSimulacao).toHaveBeenCalledTimes(1)
  })

  it('recupera após queda pela operação salva sem transmitir de novo', async () => {
    consultar.mockResolvedValue(pronta())
    await caixa.abrir(1)
    caixa.rascunho.value = resposta.texto
    registrarSimulacao.mockRejectedValueOnce(new Error('rede'))
    expect(await caixa.operar(resposta)).toBe(false)
    expect(caixa.rascunho.value).toBe(resposta.texto)
    expect(caixa.travado.value).toBe(true)
    const { operacao } = registrarSimulacao.mock.calls[0][1]
    consultar.mockResolvedValue(pronta({ versao: 3, mensagens: [{ id: 8, operacao }] }))
    await caixa.sincronizar()
    expect(caixa.confirmado.value).toBe(operacao)
    expect(caixa.rascunho.value).toBe('')
    expect(registrarSimulacao).toHaveBeenCalledTimes(1)
  })

  it('descarta o retorno da simulação ao trocar de empresa', async () => {
    consultar.mockResolvedValue(pronta())
    await caixa.abrir(1)
    caixa.rascunho.value = resposta.texto
    const lenta = delayed()
    registrarSimulacao.mockReturnValueOnce(lenta.promise)
    const envio = caixa.operar(resposta)
    sessionStorage.setItem('clienteAberto', '9')
    lenta.resolve(pronta({ versao: 3 }))
    expect(await envio).toBe(false)
    expect(caixa.atual.value).toBeNull()
    expect(caixa.rascunho.value).toBe('')
    expect(caixa.indisponivel.value).toBe(true)
  })

  it('bloqueia saídas enquanto há uma pendência e não permite adulterar o texto', async () => {
    consultar.mockResolvedValue(pronta({ saida: { bloqueio: 'Pendente' } }))
    await caixa.abrir(1)
    caixa.rascunho.value = resposta.texto
    expect(await caixa.operar(resposta)).toBe(false)
    consultar.mockResolvedValue(pronta())
    await caixa.abrir(1)
    expect(await caixa.operar({ ...resposta, texto: 'alterada' })).toBe(false)
    expect(registrarSimulacao).not.toHaveBeenCalled()
  })

  it('identifica novas entradas e limpa o aviso ao abrir a conversa', async () => {
    const nova = page()
    nova.results[0] = { ...item(1), ultima: 12, tipo: 'inbound', remetente: 'Bia' }
    listar.mockResolvedValue(nova)
    await caixa.sincronizar()
    expect(caixa.novas.has(1)).toBe(true)
    expect(caixa.avisoEntrada.value).toContain('Bia')
    await caixa.abrir(1)
    expect(caixa.novas.has(1)).toBe(false)
  })

  it('envio local isolado por conversa, removido ao revogar o canal', async () => {
    consultar.mockImplementation(async id => ({ ...item(id), minha: true }))
    await caixa.abrir(1)
    caixa.rascunho.value = 'Texto inicial'
    expect(await caixa.simular(null)).toBe(true)
    expect(executar).not.toHaveBeenCalled()
    expect(caixa.rascunho.value).toBe('')
    await caixa.abrir(2)
    expect(caixa.locais.value).toHaveLength(0)
    await caixa.abrir(1)
    expect(caixa.locais.value[0].texto).toBe('Texto inicial')
    listar.mockResolvedValueOnce(page([2]))
    await caixa.sincronizar()
    await caixa.abrir(1)
    expect(caixa.locais.value).toHaveLength(0)
  })

  it('versão nova impede o envio e mantém o rascunho', async () => {
    consultar.mockResolvedValueOnce({ ...item(1), minha: true })
    await caixa.abrir(1)
    caixa.rascunho.value = 'Minha resposta'
    consultar.mockResolvedValueOnce({ ...item(1), minha: true, versao: 3 })
    expect(await caixa.simular(null)).toBe(false)
    expect(caixa.rascunho.value).toBe('Minha resposta')
    expect(caixa.locais.value).toHaveLength(0)
  })

  it('não duplica o ensaio ao clicar duas vezes e falha de rede não perde texto', async () => {
    consultar.mockImplementation(async id => ({ ...item(id), minha: true }))
    await caixa.abrir(1)
    caixa.rascunho.value = 'Resposta'
    const lenta = delayed()
    consultar.mockReturnValueOnce(lenta.promise)
    const envio = caixa.simular(null)
    expect(await caixa.simular(null)).toBe(false)
    lenta.resolve({ ...item(1), minha: true })
    await envio
    expect(caixa.locais.value).toHaveLength(1)
    caixa.rascunho.value = 'Segunda resposta'
    consultar.mockRejectedValueOnce(new Error('rede'))
    expect(await caixa.simular(null)).toBe(false)
    expect(caixa.rascunho.value).toBe('Segunda resposta')
  })

  it('usa a proteção de rota da área', () => {
    expect(podeAbrir({ areas: {} }, 'atendimento')).toBe(false)
    expect(podeAbrir({ areas: null, is_staff: true }, 'atendimento')).toBe(false)
    expect(podeAbrir({ areas: { atendimento: 'edicao' }, atendimento_habilitado: false }, 'atendimento')).toBe(false)
    expect(podeAbrir({ areas: {}, atendimento_habilitado: true }, 'atendimento')).toBe(false)
    expect(podeAbrir({ areas: { atendimento: 'consulta' }, atendimento_habilitado: true }, 'atendimento')).toBe(true)
    expect(podeAbrir({ areas: null, atendimento_habilitado: true }, 'atendimento')).toBe(true)
  })

  it('descarta o detalhe atrasado do canal anterior', async () => {
    const first = delayed()
    consultar.mockReturnValueOnce(first.promise)
    const pending = caixa.abrir(1)
    await caixa.abrir(2)
    first.resolve(item(1))
    await pending
    expect(caixa.atual.value.id).toBe(2)
    expect(consultar.mock.calls[0][2].aborted).toBe(true)
  })

  it('trocar empresa cancela a consulta e apaga o texto local', async () => {
    await caixa.abrir(1)
    caixa.rascunho.value = 'só da Alfa'
    const next = delayed()
    listar.mockReturnValueOnce(next.promise)
    const pending = caixa.sincronizar()
    window.dispatchEvent(new Event('sellerbot:trocar-cliente'))
    next.resolve(page())
    await pending
    expect(caixa.linhas.value).toEqual([])
    expect(caixa.rascunho.value).toBe('')
    expect(caixa.atual.value).toBeNull()
  })

  it('troca de operador em outra aba invalida a seleção antes de uma ação', async () => {
    await caixa.abrir(1)
    caixa.rascunho.value = 'rascunho'
    localStorage.setItem('currentUser', JSON.stringify({ id: 4 }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'currentUser' }))
    await caixa.agir('resolver')
    expect(executar).not.toHaveBeenCalled()
    expect(caixa.atual.value).toBeNull()
    expect(caixa.rascunho.value).toBe('')
  })

  it('revogação entre páginas descarta a conta e mantém o outro rascunho', async () => {
    await caixa.abrir(1)
    caixa.rascunho.value = 'preservar'
    await caixa.abrir(2)
    caixa.rascunho.value = 'revogado'
    listar.mockResolvedValueOnce(page([1, 2], 'pagina2')).mockResolvedValue(page([1]))
    await caixa.sincronizar(true)
    expect(listar.mock.calls[2][0].cursor).toBe('pagina2')
    expect(caixa.linhas.value.map(r => r.id)).toEqual([1])
    expect(caixa.atual.value).toBeNull()
    await caixa.abrir(1)
    expect(caixa.rascunho.value).toBe('preservar')
    listar.mockResolvedValue(page())
    await caixa.sincronizar()
    await caixa.abrir(2)
    expect(caixa.rascunho.value).toBe('')
  })

  it('histórico antigo de outra versão força releitura da mensagem mais recente', async () => {
    await caixa.abrir(1)
    const changed = { ...item(1), versao: 3 }
    consultar.mockResolvedValueOnce({ ...changed, mensagens: [] }).mockResolvedValueOnce(changed)
    await caixa.abrir(1, true)
    expect(consultar).toHaveBeenCalledTimes(3)
    expect(caixa.atual.value).toEqual(changed)
  })

  it('uma ação atrasada não limpa os rascunhos ao trocar de filtro', async () => {
    await caixa.abrir(1)
    caixa.rascunho.value = 'revisar depois'
    const late = delayed()
    executar.mockReturnValueOnce(late.promise)
    const action = caixa.agir('resolver')
    caixa.filtros.rede = 'instagram'
    late.resolve(item(1))
    await action
    expect(caixa.atual.value).toBeNull()
    expect(caixa.indisponivel.value).toBe(false)
    caixa.filtros.rede = ''
    await caixa.abrir(1)
    expect(caixa.rascunho.value).toBe('revisar depois')
  })

  it('pausa em segundo plano e só libera a ação após conferir o detalhe ao retornar', async () => {
    await caixa.abrir(1)
    vi.useFakeTimers()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(30000)
    expect(listar).toHaveBeenCalledTimes(1)
    hidden.mockReturnValue(false)
    const refresh = delayed()
    consultar.mockReturnValueOnce(refresh.promise)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(1)
    expect(caixa.travado.value).toBe(true)
    refresh.resolve(item(1))
    await vi.advanceTimersByTimeAsync(1)
    expect(caixa.travado.value).toBe(false)
  })
})
