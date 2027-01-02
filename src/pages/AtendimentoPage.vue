<template>
  <main class="central">
    <header>
      <div class="head">
        <h1>{{ global ? 'Visão geral' : atual?.nome || 'Atendimento' }}</h1>
        <span class="mode"><q-icon name="science" /> Simulação</span>
        <button aria-label="Atualizar caixa" @click="recarregar"><q-icon name="refresh" /></button>
      </div>
      <nav v-if="atual" aria-label="Seções da empresa">
        <router-link v-for="(label, key) in abas" :key="key" :class="{ ativa: aba === key }"
          :to="{ name: 'atendimento', query: { aba: key } }">{{ label }}</router-link>
      </nav>
    </header>
    <div v-if="erro || semConfirmacao" class="warning" role="alert">Não foi possível atualizar o acesso às empresas.
      <button @click="atualizar">Tentar novamente</button>
    </div>
    <IndicadoresCentral v-if="global" :dados="resumo" geral />
    <template v-else-if="atual">
      <CaixaPrivada ref="caixa" v-show="aba === 'conversas'" :key="atual.id" />
      <RegistrosEmpresa v-if="aba !== 'conversas'" :aba="aba" :contas="contas" :pausado="semConfirmacao || erro" :key="atual.id + aba" ref="registros"
        @conversa="abrir" />
    </template>
    <section v-else-if="resumo" class="empty">
      <h2>Atendimento indisponível nesta empresa</h2>
      <button v-for="e in resumo.results" :key="e.id" @click="acessar(e.id)">{{ e.nome }} · {{ e.pendentes }}</button>
    </section>
    <div v-else-if="!erro" role="status">Carregando empresas…</div>
  </main>
</template>

<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { canais } from 'src/services/atendimentoService'
import CaixaPrivada from 'src/components/atendimento/CaixaPrivada.vue'
import IndicadoresCentral from 'src/components/atendimento/IndicadoresCentral.vue'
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
const abas = computed(() => ({
  conversas: 'Conversas', pedidos: 'Pedidos', oportunidades: 'Oportunidades', clientes: 'Clientes',
  indicadores: 'Indicadores', ...(contas.value?.gerencia ? { agente: 'Agente IA' } : {}), configuracoes: 'Configurações',
}))
const aba = computed(() => Object.hasOwn(abas.value, route.query.aba) ? route.query.aba : 'conversas')
function recarregar() {
  atualizar()
  caixa.value?.sincronizar()
  registros.value?.recarregar()
}
async function abrir(id) {
  await router.push({ name: 'atendimento' })
  await nextTick()
  await caixa.value?.selecionar(id)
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
nav { overflow-x: auto; border-bottom: 1px solid #cedde6; gap: 22px; scrollbar-width: thin; }
nav a { white-space: nowrap; color: #506678; text-decoration: none; font-size: 13px; font-weight: 700; padding: 11px 1px 9px; border-bottom: 3px solid transparent; }
nav a:hover, nav .ativa { color: #991849; border-color: currentColor; }
.warning { background: #fff5d9; padding: 7px 14px; color: #754406; }
.empty h2 { font: 700 18px $font-family; }
@media (max-width: 760px) {
  .central { padding: 0; gap: 0; }
  header { background: white; padding-top: 7px; }
  nav, .head { padding-inline: 14px; gap: 15px; }
  h1 { font-size: 19px; }
}
</style>
