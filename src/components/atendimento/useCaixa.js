// Uma instância por tela. Os rascunhos nunca vão para o armazenamento do navegador.
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { getClienteId } from 'src/services/clienteService'
import { listar, consultar, executar, registrarSimulacao, vender } from 'src/services/atendimentoService'

export const chave = item => [item.empresa, item.canal, item.superficie, item.id].join('/')

function operador() {
  try { return JSON.parse(localStorage.getItem('currentUser'))?.id }
  catch { return null }
}

export function useCaixa(aoAlterar, empresaEsperada) {
  const filtros = reactive({ busca: '', estado: '', rede: '', responsavel: '' })
  const linhas = ref([])
  const total = ref(0)
  const cursor = ref(null)
  const atual = ref(null)
  const selecionada = ref(null)
  const carregando = ref(false)
  const ocupada = ref(false)
  const revalidando = ref(false)
  const falha = ref('')
  const aviso = ref('')
  const indisponivel = ref(false)
  const novas = reactive(new Set())
  const avisoEntrada = ref('')
  const semResposta = new Map()
  const confirmado = ref('')
  const rascunhos = reactive(new Map())
  const ensaios = reactive(new Map())
  const locais = computed(() => atual.value ? ensaios.get(chave(atual.value))?.mensagens || [] : [])
  const cliente = getClienteId()
  const login = operador()
  let empresa = null
  let consulta, detalhe, comando, atraso, intervalo
  let encerrada = false
  let paginas = 1
  const travado = computed(() => ocupada.value || revalidando.value || !!falha.value)

  const rascunho = computed({
    get: () => atual.value ? rascunhos.get(chave(atual.value))?.texto || '' : '',
    set(texto) {
      const item = atual.value
      if (!item || item.bloqueio || travado.value || !ativa()) return
      const key = chave(item)
      if (!texto) rascunhos.delete(key)
      else rascunhos.set(key, { canal: item.canal, versao: item.versao, texto })
    },
  })
  const desatualizado = computed(() => !!rascunho.value &&
    rascunhos.get(chave(atual.value))?.versao !== atual.value.versao)

  function fechar() {
    detalhe?.abort()
    detalhe = null
    selecionada.value = atual.value = null
    aviso.value = ''
  }

  function limpar() {
    consulta?.abort()
    comando?.abort()
    fechar()
    rascunhos.clear()
    ensaios.clear()
    novas.clear()
    semResposta.clear()
    avisoEntrada.value = confirmado.value = ''
    linhas.value = []
    total.value = 0
    cursor.value = null
    empresa = null
    ocupada.value = carregando.value = false
  }

  function invalidar() {
    encerrada = true
    limpar()
    indisponivel.value = true
    falha.value = 'A sessão mudou. Reabra a caixa.'
  }

  function ativa() {
    if (encerrada) return false
    if (cliente !== getClienteId() || login !== operador() || !localStorage.getItem('accessToken')) {
      invalidar()
      return false
    }
    return !document.hidden
  }

  function erro(error) {
    if ([401, 403, 404].includes(error.response?.status)) {
      limpar()
      indisponivel.value = true
      falha.value = error.response.data?.code === 'escolha_cliente'
        ? 'Escolha um cliente no topo da tela.'
        : 'Atendimento indisponível para este acesso.'
    } else falha.value = 'Não foi possível atualizar a caixa. As ações estão pausadas.'
  }

  function aceitar(item) {
    if (item.empresa !== (empresa ?? empresaEsperada) || item.id !== selecionada.value || item.superficie !== 'privada') {
      invalidar()
      return
    }
    const key = chave(item)
    const pendente = semResposta.get(key)
    if (pendente && item.mensagens.some(m => m.operacao === pendente.operacao)) {
      semResposta.delete(key)
      if (pendente.acao === 'responder') {
        rascunhos.delete(key)
        confirmado.value = pendente.operacao
      }
      aviso.value = 'Operação localizada no histórico após reconectar.'
    }
    novas.delete(item.id)
    atual.value = item
    falha.value = ''
    revalidando.value = false
  }

  // A navegação só pode começar se a nova seleção foi aceita de forma síncrona.
  function abrir(id, antigas = false) {
    if (!ativa() || ocupada.value || !navigator.onLine) return
    detalhe?.abort()
    if (selecionada.value !== id) {
      fechar()
      selecionada.value = id
    }
    return buscarDetalhe(id, antigas)
  }

  async function buscarDetalhe(id, antigas) {
    const req = detalhe = new AbortController()
    const antes = atual.value
    try {
      const item = await consultar(id, antigas ? antes?.cursor : undefined, req.signal)
      if (req.signal.aborted || !ativa() || id !== selecionada.value) return
      if (antes && chave(antes) === chave(item)) {
        if (antigas && item.versao !== antes.versao) {
          revalidando.value = true
          return abrir(id)
        }
        if (item.versao === antes.versao) {
          const updates = new Map([...antes.mensagens, ...item.mensagens].map(m => [m.id, m]))
          item.mensagens = [...updates.values()].sort((a, b) => a.instante.localeCompare(b.instante) || a.id - b.id)
          if (!antigas) item.cursor = antes.cursor
        }
      }
      aceitar(item)
    } catch (e) {
      if (req.signal.aborted) return
      if ([403, 404].includes(e.response?.status)) {
        if (antes) {
          rascunhos.delete(chave(antes))
          ensaios.delete(chave(antes))
        }
        fechar()
        linhas.value = linhas.value.filter(row => row.id !== id)
        return sincronizar()
      }
      erro(e)
    } finally {
      if (detalhe === req) detalhe = null
    }
  }

  function conferirCanais(ids) {
    const permitidos = new Set(ids)
    if (linhas.value.some(row => !permitidos.has(row.canal))) avisoEntrada.value = ''
    for (const [key, cmd] of semResposta) if (!permitidos.has(cmd.canal)) semResposta.delete(key)
    for (const [key, item] of ensaios) if (!permitidos.has(item.canal)) ensaios.delete(key)
    for (const [key, draft] of rascunhos) if (!permitidos.has(draft.canal)) rascunhos.delete(key)
    const canal = atual.value?.canal ?? linhas.value.find(row => row.id === selecionada.value)?.canal
    if (canal && !permitidos.has(canal)) fechar()
    const anteriores = linhas.value
    linhas.value = anteriores.filter(row => permitidos.has(row.canal))
    if (linhas.value.length !== anteriores.length) {
      total.value = linhas.value.length
      cursor.value = null
    }
  }

  async function sincronizar(mais = false) {
    if (!ativa() || ocupada.value || !navigator.onLine) return
    consulta?.abort()
    const req = consulta = new AbortController()
    carregando.value = true
    try {
      const unicas = new Map()
      let page
      const quantidade = paginas + Number(mais)
      for (let i = 0; i < quantidade; i++) {
        const canais = page?.canais
        page = await listar({ ...filtros, cursor: page?.cursor }, req.signal)
        if (req.signal.aborted || !ativa()) return
        if ((empresaEsperada && page.empresa !== empresaEsperada) || (cliente && page.empresa !== cliente) || (empresa && page.empresa !== empresa)) {
          invalidar()
          return
        }
        empresa = page.empresa
        conferirCanais(page.canais)
        if (canais && canais.join() !== page.canais.join()) {
          paginas = 1
          return sincronizar()
        }
        page.results.forEach(row => unicas.set(row.id, row))
        if (!page.cursor) break
      }
      const anteriores = new Map(linhas.value.map(r => [r.id, r.ultima]))
      for (const row of unicas.values()) {
        if (row.tipo === 'inbound' && row.ultima && anteriores.has(row.id) && anteriores.get(row.id) !== row.ultima) {
          if (row.id !== selecionada.value) novas.add(row.id)
          avisoEntrada.value = 'Nova mensagem de ' + row.remetente
        }
      }
      linhas.value = [...unicas.values()]
      cursor.value = page.cursor
      total.value = page.count
      paginas = quantidade
      indisponivel.value = false
      if (selecionada.value) {
        if (!detalhe) await abrir(selecionada.value)
      } else {
        falha.value = ''
        revalidando.value = false
      }
    } catch (e) {
      if (!req.signal.aborted) erro(e)
    } finally {
      if (consulta === req) {
        consulta = null
        carregando.value = false
      }
    }
  }

  // Revalida a permissão com uma leitura. Texto, arquivos e gravações ficam só na memória.
  async function simular(anexo) {
    const item = atual.value
    if (!item?.minha || item.bloqueio || travado.value || !ativa() || !navigator.onLine) return false
    const texto = rascunho.value.trim()
    if (!texto && !anexo) return false
    const todas = [...ensaios.values()].flatMap(v => v.mensagens)
    const bytes = todas.reduce((n, m) => n + (m.anexo?.arquivo.size || 0), 0)
    if (todas.length >= 100 || bytes + (anexo?.arquivo.size || 0) > 40 * 1024 ** 2) {
      aviso.value = 'Limite da simulação nesta aba. Limpe os envios de teste para continuar.'
      return false
    }
    consulta?.abort()
    detalhe?.abort()
    ocupada.value = true
    aviso.value = ''
    try {
      await buscarDetalhe(item.id, false)
      const novo = atual.value
      if (!ativa() || !novo || novo === item || chave(item) !== chave(novo) || falha.value) return false
      if (novo.versao !== item.versao || !novo.minha || novo.bloqueio) {
        aviso.value = 'A conversa mudou. Revise antes de simular o envio.'
        return false
      }
      const mensagem = { id: crypto.randomUUID(), instante: new Date().toISOString(), texto, anexo }
      ensaios.set(chave(item), { canal: item.canal, mensagens: [...locais.value, mensagem] })
      rascunhos.delete(chave(item))
      return true
    } finally {
      ocupada.value = false
    }
  }

  async function operar(dados, arquivo) {
    const item = atual.value
    if (!item?.saida || !ativa() || travado.value || !navigator.onLine) return false
    const resposta = dados.acao === 'responder'
    if (resposta && (dados.texto !== rascunho.value.trim() || (!dados.texto && !arquivo))) return false
    if (resposta || dados.acao === 'repetir') {
      if (!item.minha || item.bloqueio || item.saida.bloqueio || (resposta && desatualizado.value)) return false
    } else if (!item.saida.controle) return false
    consulta?.abort()
    detalhe?.abort()
    ocupada.value = true
    aviso.value = ''
    const req = comando = new AbortController()
    const key = chave(item)
    const cmd = { ...dados, canal: item.canal, versao: item.versao, revisao: item.saida.revisao, operacao: crypto.randomUUID() }
    // Sem confirmação, conferir a operação pelo identificador no histórico. Nunca repetir automaticamente.
    semResposta.set(key, { acao: cmd.acao, operacao: cmd.operacao, canal: cmd.canal })
    try {
      const resultado = await registrarSimulacao(item.id, cmd, arquivo, req.signal)
      if (req.signal.aborted || !ativa() || selecionada.value !== item.id) return false
      if (chave(resultado) !== key) {
        invalidar()
        return false
      }
      semResposta.delete(key)
      aceitar(resultado)
      if (resposta) rascunhos.delete(key)
      aoAlterar?.()
      return true
    } catch (e) {
      if (req.signal.aborted || !ativa() || selecionada.value !== item.id) return false
      const { status, data } = e.response || {}
      if (status >= 400 && status < 500) semResposta.delete(key)
      if (status === 409) {
        if (data?.atual) aceitar(data.atual)
        aviso.value = data?.detail || 'A conversa mudou. Confira o histórico.'
      } else if ([400, 413].includes(status)) {
        aviso.value = data?.detail || data?.[0] || 'Confira a mensagem e o arquivo.'
      } else if ([403, 404].includes(status)) {
        revalidando.value = true
        aviso.value = 'Ação indisponível. Confira suas permissões.'
      } else {
        falha.value = 'Sem confirmação. Atualize a conversa e confira o histórico antes de continuar.'
      }
      return false
    } finally {
      ocupada.value = false
      if (!req.signal.aborted && !falha.value) sincronizar()
    }
  }

  function limparEnvios() {
    if (!atual.value || ocupada.value) return
    ensaios.delete(chave(atual.value))
    aviso.value = ''
  }

  async function agir(acao, destino) {
    const item = atual.value
    const venda = acao === 'venda'
    if (!ativa() || !item || travado.value || !navigator.onLine) return
    if (venda ? item.bloqueio || !item.minha : !item.acoes.includes(acao)) return
    consulta?.abort()
    detalhe?.abort()
    ocupada.value = true
    aviso.value = ''
    const req = comando = new AbortController()
    try {
      const resposta = venda ? await vender(item, destino, req.signal) : await executar(item, acao, destino, req.signal)
      aoAlterar?.()
      if (!req.signal.aborted && ativa() && selecionada.value === item.id) {
        aceitar(resposta)
        return true
      }
    } catch (e) {
      if (req.signal.aborted || !ativa() || selecionada.value !== item.id) return
      const status = e.response?.status
      if (status === 409) {
        if (e.response.data.atual) aceitar(e.response.data.atual)
        aviso.value = 'A conversa mudou. Confira o responsável e as mensagens.'
      } else if ([403, 404].includes(status)) {
        revalidando.value = true
        aviso.value = 'Ação indisponível. Confira suas permissões.'
      } else if (status === 400) aviso.value = 'Confira o produto e o valor em reais.'
      else erro(e)
    } finally {
      ocupada.value = false
      if (!req.signal.aborted && !falha.value) await sincronizar()
    }
  }

  watch(filtros, () => {
    clearTimeout(atraso)
    consulta?.abort()
    fechar()
    paginas = 1
    novas.clear()
    avisoEntrada.value = ''
    linhas.value = []
    total.value = 0
    cursor.value = null
    atraso = setTimeout(() => sincronizar(), 180)
  }, { flush: 'sync' })

  function atualizar() {
    if (!ativa() || !navigator.onLine) {
      consulta?.abort()
      detalhe?.abort()
      revalidando.value = true
      if (!navigator.onLine && !encerrada) falha.value = 'Sem conexão. O rascunho permanece nesta aba.'
    } else sincronizar()
  }
  const sessao = event => {
    if (!event.key || ['currentUser', 'accessToken'].includes(event.key)) ativa()
  }
  const eventos = { 'sellerbot:trocar-cliente': invalidar, storage: sessao, focus: atualizar, offline: atualizar, online: atualizar }
  onMounted(() => {
    atualizar()
    intervalo = setInterval(() => { if (!consulta && !detalhe) sincronizar() }, 5000)
    for (const [tipo, fn] of Object.entries(eventos)) window.addEventListener(tipo, fn)
    document.addEventListener('visibilitychange', atualizar)
  })
  onBeforeUnmount(() => {
    invalidar()
    clearInterval(intervalo)
    clearTimeout(atraso)
    for (const [tipo, fn] of Object.entries(eventos)) window.removeEventListener(tipo, fn)
    document.removeEventListener('visibilitychange', atualizar)
  })

  return { filtros, linhas, total, cursor, atual, selecionada, carregando, ocupada, travado, falha, aviso,
    indisponivel, rascunho, desatualizado, operar, novas, avisoEntrada, confirmado, abrir, fechar, sincronizar, agir, locais, simular, limparEnvios }
}
