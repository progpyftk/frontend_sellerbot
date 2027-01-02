import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { empresas } from 'src/services/atendimentoService'
import { getClienteId, podeVerTodos } from 'src/services/clienteService'

export const centralKey = Symbol('atendimento')
export const moeda = valor => Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const rede = nome => nome === 'instagram' ? 'Instagram' : 'WhatsApp'

export function useCentral(user, acessar) {
  const resumo = ref(null)
  const erro = ref(false)
  const cliente = getClienteId()
  const atual = computed(() => resumo.value?.results.find(r => !user.value?.nivel || r.id === cliente))
  const global = computed(() => !cliente && podeVerTodos(user.value) && resumo.value?.geral)
  let leitura, timer, encerrada = false

  function limpar() {
    encerrada = true
    leitura?.abort()
    resumo.value = null
    erro.value = true
  }

  function validar() {
    let login
    try { login = JSON.parse(localStorage.getItem('currentUser'))?.id } catch { limpar() }
    if (login !== user.value?.id || !localStorage.getItem('accessToken') || cliente !== getClienteId()) limpar()
    return !encerrada
  }

  async function atualizar() {
    if (!user.value?.atendimento_habilitado || !validar() || document.hidden) return
    leitura?.abort()
    const req = leitura = new AbortController()
    try {
      const data = await empresas(req.signal)
      if (req.signal.aborted || !validar()) return
      resumo.value = data
      erro.value = false
    } catch (e) {
      if (req.signal.aborted) return
      if ([401, 403, 404].includes(e.response?.status)) resumo.value = null
      erro.value = true
    } finally {
      if (leitura === req) leitura = null
    }
  }
  const eventos = { focus: atualizar, online: atualizar, storage: validar, 'sellerbot:trocar-cliente': limpar }
  watch(() => user.value?.atendimento_habilitado, ativo => {
    leitura?.abort()
    resumo.value = null
    if (ativo) atualizar()
    else erro.value = true
  }, { immediate: true })
  onMounted(() => {
    timer = setInterval(() => { if (!leitura) atualizar() }, 20000)
    for (const [event, fn] of Object.entries(eventos)) window.addEventListener(event, fn)
    document.addEventListener('visibilitychange', atualizar)
  })
  onBeforeUnmount(() => {
    limpar()
    clearInterval(timer)
    for (const [event, fn] of Object.entries(eventos)) window.removeEventListener(event, fn)
    document.removeEventListener('visibilitychange', atualizar)
  })
  return { atual, global, resumo, erro, atualizar, acessar, validar }
}
