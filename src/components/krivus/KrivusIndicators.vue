<template>
  <section>
    <div class="row items-center justify-between q-mb-md">
      <h2>Desempenho</h2>
      <q-select aria-label="Período de desempenho" v-model="days" :options="[7, 30, 90]" :option-label="n => 'Últimos ' + n + ' dias'" dense outlined />
    </div>
    <q-skeleton v-if="loading" height="110px" />
    <template v-else-if="stats">
      <SbKpiGrid :columns="4">
        <SbKpiCard label="Vendas" variant="teal" :value="money(stats.gmv_total)" />
        <SbKpiCard label="Pedidos" variant="sky" :value="valueOf(stats.orders_total)" />
        <SbKpiCard label="Anúncios ativos" variant="indigo" :value="valueOf(stats.active_items_total)" sub="Mercado Livre" />
        <SbKpiCard label="Mensalidades ativas" variant="green" :value="money(stats.receita_consultoria_mensal)" />
      </SbKpiGrid>
      <div class="row items-center justify-between q-mt-lg">
        <h2>Situação da carteira</h2>
        <router-link class="to-board" to="/krivus/pipeline">Ver quadro <q-icon name="arrow_forward" /></router-link>
      </div>
      <nav class="distribution" aria-label="Filtrar carteira por situação">
        <router-link v-for="item in stats.situation_distribution" :key="item.situacao"
          :to="{name:'krivus-overview',query:{situacao:item.situacao}}">
          {{ item.label }} <strong>{{ item.total }}</strong>
        </router-link>
      </nav>
      <h2>Estágios operacionais</h2>
      <p class="kr-muted">Os totais de desempenho e os estágios excluem cadastros pausados ou encerrados.</p>
      <section class="stages kr-surface">
        <div v-for="stage in stats.stage_distribution" :key="stage.stage">
          <button :aria-expanded="opened === stage.stage" :disabled="!stage.total"
            @click="opened = opened === stage.stage ? null : stage.stage">
            <span>{{ stage.stage === 'lead' ? 'Primeiro contato' : stage.label }}</span>
            <span class="track"><span :style="{width: 100 * stage.total / (stats.clientes_ativos || 1) + '%'}"></span></span>
            <strong>{{ stage.total }}</strong>
            <q-icon :name="opened === stage.stage ? 'expand_less' : 'expand_more'" />
          </button>
          <div class="people" v-if="opened === stage.stage">
            <router-link v-for="client in atStage(stage)" :key="client.id" :to="{name:'krivus-client',params:{slug:client.slug}}">
              {{ client.nome }} <q-icon name="arrow_forward" />
            </router-link>
            <span v-if="!atStage(stage).length">Lista de clientes indisponível.</span>
          </div>
        </div>
      </section>
    </template>
    <p v-else role="alert">Indicadores indisponíveis para o período.</p>
    <h2>Cobranças</h2>
    <SbKpiGrid v-if="billing" :columns="4">
      <SbKpiCard label="Pendente" variant="amber" :value="money(billing.pendente_total)" />
      <SbKpiCard label="Atrasado" variant="red" :value="money(billing.atrasado_total)" />
      <SbKpiCard label="Recebido no mês" variant="green" :value="money(billing.recebido_mes_total)" />
      <SbKpiCard label="Faturas em aberto" variant="slate" :value="valueOf(billing.invoices_pendentes)" />
    </SbKpiGrid>
    <p v-else-if="failed">Cobranças indisponíveis.</p>
    <q-skeleton v-else height="110px" />
  </section>
</template>

<script setup>
import { ref, watch, inject } from 'vue'
import KrivusService from 'src/services/KrivusService'
import SbKpiGrid from 'src/components/common/SbKpiGrid.vue'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'

const { clients } = inject('krivus-portfolio')
const opened = ref(null)
const atStage = stage => clients.value.filter(c => c.status === 'ativo' && c.current_stage === stage.stage)
const days = ref(30)
const stats = ref(null)
const billing = ref(null)
const loading = ref(true)
const failed = ref(false)
const valueOf = v => v == null ? '—' : Number(v).toLocaleString('pt-BR')
const money = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
KrivusService.getBillingOverview().then(({ data }) => { billing.value = data }).catch(() => { failed.value = true })
watch(days, async (n, _, onCleanup) => {
  let cancelled = false
  onCleanup(() => { cancelled = true })
  loading.value = true
  try {
    const { data } = await KrivusService.getOverview(n)
    if (!cancelled) stats.value = data
  } catch {
    if (!cancelled) stats.value = null
  } finally {
    if (!cancelled) loading.value = false
  }
}, { immediate: true })
</script>

<style scoped>
h2 { margin: 24px 0 16px; line-height: 1.3; font-weight: 700; font-size: 20px; }
a { text-decoration: none; color: var(--kr-ink); }
.stages { padding:12px 18px; }
button { border:0; background:none; color:var(--kr-ink); border-radius:8px; display:grid; align-items:center; grid-template-columns: minmax(110px,24%) 1fr 30px 18px; gap:10px; padding:8px; width:100%; min-height:44px; text-align:left; font:inherit; font-weight:650; }
button:disabled { color:var(--kr-muted); }
button:disabled i { visibility:hidden; }
button:enabled { cursor:pointer; }
button:enabled:hover,button[aria-expanded=true] { background:#f6f9fb; }
.track { background:#eef2f5; height:9px; border-radius:8px; overflow:hidden; }
.track span { display:block; height:100%; background:linear-gradient(90deg,#134c5c,#11987f); border-radius:8px; animation:bar .6s both; transform-origin:left; }
@keyframes bar { from { transform:scaleX(0); } }
.people { display:flex; flex-wrap:wrap; gap:12px; animation:kr-reveal .25s; }
.people a { color:var(--kr-wine); font-weight:650; padding:12px; }
@media(max-width:600px){ .stages { padding:6px; } button { gap:6px; font-size:12px; } }
.distribution { display:flex; flex-wrap:wrap; gap:8px; }
.distribution a { display:flex; flex:1 1 148px; justify-content:space-between; align-items:center; gap:8px; min-height:48px; padding:8px 14px; background:white; border:1px solid var(--kr-line); border-radius:12px; color:var(--kr-ink); font-weight:700; text-decoration:none; }
.distribution a:hover { border-color:var(--kr-wine); }
.distribution strong { font-size:18px; color:var(--kr-wine); }
.to-board { font-weight:700; color:var(--kr-wine); text-decoration:none; padding-block:12px; }
</style>
