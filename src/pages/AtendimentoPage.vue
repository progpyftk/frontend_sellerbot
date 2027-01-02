<template>
  <main class="central">
    <header>
      <div class="head">
        <h1>{{ global ? 'Visão geral' : atual?.nome || 'Atendimento' }}</h1>
        <span class="mode"><q-icon name="science" /> Simulação</span>
        <button aria-label="Atualizar caixa" @click="recarregar"><q-icon name="refresh" /></button>
      </div>
      <nav v-if="atual" aria-label="Seções da empresa">
        <router-link v-for="(label, key) in abas" :key="key"
          :class="{ ativa: aba === key, extra: key in extras }" :to="destino(key)">{{ label }}</router-link>
        <button class="mais" aria-label="Mais seções" aria-haspopup="true" :aria-expanded="mais"
          :class="{ ativa: aba in extras }">
          {{ extras[aba] || 'Mais' }} <q-icon name="expand_more" size="18px" />
          <q-menu v-model="mais" auto-close anchor="bottom right" self="top right">
            <nav class="sections" aria-label="Outras seções">
              <router-link v-for="(label, key) in extras" :key="key"
                :class="{ ativa: aba === key }" :to="destino(key)">{{ label }}</router-link>
            </nav>
          </q-menu>
        </button>
      </nav>
    </header>
    <div v-if="erro || semConfirmacao" class="warning" role="alert">Não foi possível atualizar o acesso às empresas.
      <button @click="atualizar">Tentar novamente</button>
    </div>
    <IndicadoresCentral v-if="global" :dados="resumo" geral />
    <template v-else-if="atual">
      <CaixaPrivada ref="caixa" :visivel="aba === 'conversas'" v-show="aba === 'conversas'" :key="atual.id" />
      <PerfilAgente v-if="contas?.gerencia && contas.empresa === atual.id" v-show="aba === 'agente'"
        :key="'agente-' + atual.id" ref="agente" :visivel="aba === 'agente'" :pausado="semConfirmacao || erro" />
      <RegistrosEmpresa v-if="aba !== 'conversas' && aba !== 'agente'" :aba="aba" :contas="contas"
        :bloqueio="bloqueio" :key="atual.id + aba" ref="registros" @conversa="abrir" />
    </template>
    <section v-else-if="resumo" class="empty">
      <h2>Atendimento indisponível nesta empresa</h2>
      <button v-for="e in resumo.results" :key="e.id" @click="acessar(e.id)">{{ e.nome }} · {{ e.pendentes }}</button>
    </section>
    <div v-else-if="!erro" role="status">Carregando empresas…</div>
  </main>
</template>

<script setup>
import { computed, inject, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { canais } from 'src/services/atendimentoService'
import CaixaPrivada from 'src/components/atendimento/CaixaPrivada.vue'
import IndicadoresCentral from 'src/components/atendimento/IndicadoresCentral.vue'
import PerfilAgente from 'src/components/atendimento/PerfilAgente.vue'
import RegistrosEmpresa from 'src/components/atendimento/RegistrosEmpresa.vue'
import { centralKey } from 'src/components/atendimento/useCentral'

const route = useRoute()
const router = useRouter()
const { atual, resumo, global, acessar, atualizar, erro } = inject(centralKey)
const contas = ref()
const semConfirmacao = ref(false)
watch(resumo, async (_, anterior, cancelar) => {
  const id = atual.value?.id
  if (contas.value?.empresa !== id) contas.value = undefined
  if (!id) return
  const req = new AbortController()
  cancelar(() => req.abort())
  try {
    const data = await canais(req.signal)
    if (req.signal.aborted) return
    contas.value = data.empresa === id ? data : undefined
    semConfirmacao.value = false
  } catch (e) {
    if (req.signal.aborted) return
    if ([401, 403, 404].includes(e.response?.status)) contas.value = undefined
    semConfirmacao.value = true
  }
}, { immediate: true })
const caixa = ref()
const registros = ref()
const agente = ref()
const mais = ref(false)
const extras = computed(() => ({
  oportunidades: 'Oportunidades', clientes: 'Clientes', indicadores: 'Indicadores',
  ...(contas.value?.gerencia ? { agente: 'Agente IA' } : {}), configuracoes: 'Configurações',
}))
const abas = computed(() => ({ conversas: 'Conversas', pedidos: 'Pedidos', ...extras.value }))
const aba = computed(() => Object.hasOwn(abas.value, route.query.aba) ? route.query.aba : 'conversas')
const destino = key => ({ name: 'atendimento', query: { aba: key } })
const impedimento = ref('')
const bloqueio = computed(() => caixa.value?.ocupada ? 'Aguarde a conclusão da ação na conversa antes de abrir outro contato.'
  : caixa.value?.indisponivel ? 'A caixa está indisponível. Atualize a página para continuar.' : impedimento.value)
watch([aba, resumo], () => { impedimento.value = '' })
function recarregar() {
  atualizar()
  caixa.value?.sincronizar()
  registros.value?.recarregar()
  if (aba.value === 'agente') agente.value?.recarregar()
}
function abrir(id) {
  // A seleção limpa o detalhe anterior antes de tornar a caixa visível.
  if (!caixa.value?.selecionar(id)) {
    impedimento.value = 'Não foi possível abrir a conversa. Confira sua conexão e tente novamente.'
    return
  }
  router.push({ name: 'atendimento' })
}
</script>

<style lang="scss" scoped>
@import 'src/css/tokens.scss';
.central {
  display: flex; flex-direction: column; gap: 14px; padding: 16px 22px 20px;
  height: calc(100dvh - #{$app-header-h}); color: #152d43;
  font: 500 14px/1.45 $font-family;
}
.head, nav { display: flex; align-items: center; gap: 14px; }
h1 { font: 800 25px/1.25 $font-family; letter-spacing: -.04em; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mode { display: flex; gap: 4px; align-items: center; border-radius: 20px; color: #415c73; background: #dce9f0; padding: 5px 10px; font-size: 11px; font-weight: 800; }
button { font: inherit; cursor: pointer; color: #991849; background: white; padding: 6px 10px; border: 1px solid #cedee8; border-radius: 9px; }
.head button { margin-left: auto; color: #36526a; padding: 4px 7px; font-size: 19px; }
.mais { display: none; }
nav { overflow-x: auto; border-bottom: 1px solid #cedde6; gap: 22px; scrollbar-width: thin; }
nav a { white-space: nowrap; color: #506678; text-decoration: none; font-size: 13px; font-weight: 700; padding: 11px 1px 9px; border-bottom: 3px solid transparent; }
nav a:hover, nav .ativa { color: #991849; border-color: currentColor; }
.warning { background: #fff5d9; padding: 7px 14px; color: #754406; }
.empty h2 { font: 700 18px $font-family; }
.sections { display: flex; flex-direction: column; gap: 0; min-width: 205px; padding: 6px; align-items: stretch; }
.sections a { padding: 13px 16px; border: 0; border-radius: 7px; }
.sections .ativa { background: #fdf2f7; }
@media (max-width: 760px) {
  .central { padding: 0; gap: 0; }
  header { background: white; padding-top: 7px; }
  .head { padding-inline: 12px; gap: 10px; }
}
header { container: navegacao / inline-size; }
@container navegacao (max-width: 760px) {
  header nav { display: grid; grid-template-columns: 1fr 1fr 1.45fr; gap: 0; overflow: visible; }
  header nav .extra { display: none; }
  header nav a, .mais { font-size: 13px; text-align: center; padding: 12px 0 9px; min-height: 44px; }
  .mais { display: flex; justify-content: center; align-items: center; font-weight: 700; color: #506678;
    border: 0; border-bottom: 3px solid transparent; border-radius: 0; }
  .mais.ativa { color: #991849; border-color: currentColor; background: #fcf4f8; }
  h1 { font-size: 19px; }
}
</style>
