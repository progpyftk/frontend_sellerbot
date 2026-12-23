<template>
  <section>
    <div class="row items-center justify-between q-mb-md">
      <h2>Desempenho</h2>
      <q-select v-model="days" :options="[7, 30, 90]" :option-label="n => 'Últimos ' + n + ' dias'" dense outlined />
    </div>
    <q-skeleton v-if="loading" height="110px" />
    <template v-else-if="stats">
      <SbKpiGrid :columns="4">
        <SbKpiCard label="Vendas" variant="teal" :value="money(stats.gmv_total)" />
        <SbKpiCard label="Pedidos" variant="sky" :value="valueOf(stats.orders_total)" />
        <SbKpiCard label="Anúncios ativos" variant="indigo" :value="valueOf(stats.active_items_total)" sub="Mercado Livre" />
        <SbKpiCard label="Mensalidades ativas" variant="green" :value="money(stats.receita_consultoria_mensal)" />
      </SbKpiGrid>
      <h2>Estágios operacionais</h2>
      <div class="row q-gutter-sm">
        <router-link to="/krivus/pipeline" class="kr-surface q-pa-md" v-for="stage in stats.stage_distribution" :key="stage.stage">
          {{ stage.label }} · <b>{{ stage.total }}</b>
        </router-link>
      </div>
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
import { ref, watch } from 'vue'
import KrivusService from 'src/services/KrivusService'
import SbKpiGrid from 'src/components/common/SbKpiGrid.vue'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'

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
</style>
