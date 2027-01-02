import { inject, onBeforeUnmount, ref, watch } from 'vue'
import { comercial } from 'src/services/atendimentoService'
import { centralKey } from './useCentral'

// Descartar páginas antigas ao trocar o escopo, inclusive em retornos fora de ordem.
export function useRegistros(aba, item) {
  const { atual, resumo, validar } = inject(centralKey)
  const id = atual.value.id
  const linhas = ref([])
  const dados = ref()
  const falha = ref('')
  const carregando = ref(false)
  let req, paginas = 1
  async function carregar(mais = false) {
    if (!validar() || !aba) return
    req?.abort()
    const leitura = req = new AbortController()
    carregando.value = true
    try {
      const quantidade = paginas + Number(mais)
      const registros = []
      let pagina
      for (let i = 0; i < quantidade; i++) {
        const anteriores = pagina?.canais
        pagina = await comercial({ aba, conversa: item?.id, cursor: pagina?.cursor }, leitura.signal)
        if (leitura.signal.aborted || !validar()) return
        if (pagina.empresa !== id || (item && (pagina.conversa !== item.id || pagina.versao !== item.versao))) {
          throw new Error('Escopo desatualizado')
        }
        if (anteriores && anteriores.join() !== pagina.canais.join()) {
          linhas.value = []
          dados.value = undefined
          paginas = 1
          return carregar()
        }
        registros.push(...pagina.results)
        if (!pagina.cursor) break
      }
      dados.value = pagina
      linhas.value = registros
      paginas = quantidade
      falha.value = ''
    } catch {
      if (leitura.signal.aborted) return
      dados.value = undefined
      linhas.value = []
      falha.value = 'Não foi possível conferir os registros. Atualize a caixa.'
    } finally {
      if (leitura === req) carregando.value = false
    }
  }
  watch(resumo, () => carregar(), { immediate: true })
  onBeforeUnmount(() => req?.abort())
  return { linhas, dados, falha, carregar, carregando }
}
