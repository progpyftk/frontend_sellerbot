<template>
  <q-page>
    <div class="kr-wrap">
      <div class="kr-heading">
        <div><h1>Cobranças</h1><p>Faturas, vencimentos e recibos dos clientes</p></div>
        <q-btn color="primary" label="Nova cobrança" icon="add" unelevated @click="openNewInvoice" />
      </div>
      <h2>Totais da carteira</h2>
      <SbKpiGrid :columns="3" v-if="overview">
        <SbKpiCard label="Pendente" variant="amber" :value="formatCurrency(overview.pendente_total)" />
        <SbKpiCard label="Atrasado" variant="red" :value="formatCurrency(overview.atrasado_total)" />
        <SbKpiCard label="Recebido no mês" variant="green" :value="formatCurrency(overview.recebido_mes_total)" />
      </SbKpiGrid>
      <q-skeleton v-else-if="loadingOverview" height="90px" />
      <p v-else role="alert">Totais indisponíveis.</p>
      <h2>Faturas</h2>
      <div class="kr-filters">
        <q-select :model-value="route.query.cliente" :options="clientOptions" dense outlined emit-value map-options
          label="Cliente" clearable @update:model-value="setClient" />
        <q-select v-model="statusFilter" :options="statusOptions" dense outlined emit-value map-options clearable label="Situação" />
        <q-input v-model="month" dense outlined clearable type="month" label="Competência" stack-label />
        <q-btn v-if="route.query.invoice" outline color="primary" label="Ver outras faturas" @click="setClient(route.query.cliente)" />
      </div>
      <q-skeleton v-if="loadingInvoices" height="120px" />
      <SbEmptyState v-else-if="failed" variant="error" title="Não foi possível consultar as faturas">
        <template #action><q-btn flat color="primary" label="Tentar novamente" @click="loadInvoices" /></template>
      </SbEmptyState>
      <SbEmptyState v-else-if="!filtered.length" title="Nenhuma cobrança encontrada"
        :message="invoices.length ? 'Confira o cliente, a competência e a situação.' : 'Não há faturas registradas na carteira.'" />
      <section v-else class="kr-surface records">
        <article v-for="invoice in filtered" :key="invoice.id">
          <div>
            <router-link :to="{ name: 'krivus-client', params: { slug: invoice.client_slug } }">
              {{ invoice.client_nome }}
            </router-link>
            <small>{{ invoice.tipo === 'setup' ? 'Implantação' : 'Mensalidade' }} · {{ formatMonth(invoice.competencia) }}</small>
          </div>
          <div><b>{{ formatCurrency(invoice.valor) }}</b><small>Vencimento · {{ formatDate(invoice.data_vencimento) }}</small></div>
          <div>
            <SbBadge :variant="statusVariant(invoice.status)">{{ invoice.status }}</SbBadge>
            <small v-if="invoice.data_pagamento">Pago em {{ formatDate(invoice.data_pagamento) }}</small>
          </div>
          <div>
            <q-btn v-if="['pendente','atrasado'].includes(invoice.status)" flat color="positive" label="Marcar pago"
              :disable="!!paying" :loading="paying === invoice.id" @click="confirmPayment(invoice)" />
            <q-btn v-if="invoice.documento_recibo" flat icon="download" color="primary" label="Recibo" @click="receipt(invoice)" />
          </div>
        </article>
      </section>
    </div>
    <!-- Dialog: nova cobrança manual -->
    <q-dialog v-model="newInvoiceDialog">
      <q-card style="width: 470px; max-width: 95vw">
        <q-card-section><div class="text-h6">Nova cobrança</div></q-card-section>
        <q-card-section class="q-gutter-sm">
          <q-select
            v-model="newInvoice.client_slug"
            :options="clientOptions"
            emit-value map-options
            label="Cliente" outlined dense autofocus
          />
          <q-select
            v-model="newInvoice.tipo"
            :options="[{label:'Setup/Implementação',value:'setup'},{label:'Mensalidade Gestão Contínua',value:'mensalidade'}]"
            emit-value map-options label="Tipo" outlined dense
          />
          <div class="row q-gutter-sm">
            <q-input v-model="newInvoice.competencia" label="Competência" type="date" outlined dense style="flex:1 1 155px" hint="Mês faturado" />
            <q-input v-model="newInvoice.data_vencimento" label="Vencimento" type="date" outlined dense style="flex:1 1 155px" />
          </div>
          <q-input v-model.number="newInvoice.valor" label="Valor" prefix="R$" type="number" outlined dense />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" color="grey" v-close-popup />
          <q-btn
            unelevated color="primary" label="Criar"
            :loading="savingInvoice"
            :disable="!newInvoice.client_slug || !(newInvoice.valor > 0) || !newInvoice.competencia || !newInvoice.data_vencimento"
            @click="saveInvoice"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, inject } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import { downloadPdf } from 'src/components/krivus/downloadPdf'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'
import SbKpiGrid from 'src/components/common/SbKpiGrid.vue'
import SbBadge from 'src/components/common/SbBadge.vue'


const $q = useQuasar()

const invoices = ref([])
const overview = ref(null)
const { clients, loadAlerts } = inject('krivus-portfolio')
const route = useRoute()
const router = useRouter()
const month = ref(null)
const failed = ref(false)
const paying = ref(null)
const loadingInvoices = ref(true)
const loadingOverview = ref(true)
const statusFilter = ref(null)
const newInvoiceDialog = ref(false)
const savingInvoice = ref(false)
const newInvoice = ref({})

const clientOptions = computed(() => clients.value.map((c) => ({ label: c.nome, value: c.slug })))

const statusOptions = [
  { label: 'Pendente', value: 'pendente' },
  { label: 'Pago', value: 'pago' },
  { label: 'Atrasado', value: 'atrasado' },
  { label: 'Cancelado', value: 'cancelado' },
]

const filtered = computed(() => invoices.value.filter(invoice =>
  (!route.query.cliente || invoice.client_slug === route.query.cliente)
    && (!route.query.invoice || String(invoice.id) === route.query.invoice)
    && (!month.value || invoice.competencia?.startsWith(month.value))
    && (!statusFilter.value || statusFilter.value === invoice.status)
))

function setClient(slug) {
  router.replace({ query: { cliente: slug || undefined } })
}

function formatCurrency(v) {
  if (!v && v !== 0) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}
function formatDate(d) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

function formatMonth(d) {
  if (!d) return '—'
  const [y, m] = d.split('-')
  return `${m}/${y}`
}

function statusVariant(s) {
  return { pendente: 'amber', pago: 'green', atrasado: 'red', cancelado: 'slate' }[s] || 'slate'
}

async function loadInvoices() {
  loadingInvoices.value = true
  try {
    failed.value = false
    invoices.value = (await KrivusService.getAllInvoices()).data
  } catch {
    failed.value = true
  } finally {
    loadingInvoices.value = false
  }
}

async function loadOverview() {
  loadingOverview.value = true
  try {
    const res = await KrivusService.getBillingOverview()
    overview.value = res.data
  } catch {
    overview.value = null
  } finally {
    loadingOverview.value = false
  }
}

function confirmPayment(invoice) {
  $q.dialog({
    title: 'Confirmar recebimento',
    message: invoice.client_nome + ' · ' + formatMonth(invoice.competencia) + ' · ' + formatCurrency(invoice.valor),
    cancel: { label: 'Cancelar', flat: true },
    ok: { label: 'Marcar pago' },
  }).onOk(async () => {
    paying.value = invoice.id
    try {
      await KrivusService.markInvoicePaid(invoice.client_slug, invoice.id)
      await Promise.all([loadInvoices(), loadOverview(), loadAlerts()])
      $q.notify({ type: 'positive', message: 'Pagamento registrado.' })
    } catch {
      $q.notify({ type: 'negative', message: 'Não foi possível registrar o pagamento.' })
    } finally {
      paying.value = null
    }
  })
}

async function receipt(invoice) {
  try {
    await downloadPdf(invoice.client_slug, invoice.documento_recibo, 'recibo-' + invoice.id)
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível baixar o recibo.' })
  }
}

function openNewInvoice() {
  const today = new Date()
  const firstOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  newInvoice.value = {
    client_slug: route.query.cliente || null,
    tipo: 'setup',
    competencia: firstOfMonth,
    data_vencimento: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    valor: null,
  }
  newInvoiceDialog.value = true
}

async function saveInvoice() {
  savingInvoice.value = true
  try {
    const { client_slug: slug, ...payload } = newInvoice.value
    await KrivusService.createInvoice(slug, payload)
    await Promise.all([loadInvoices(), loadOverview(), loadAlerts()])
    setClient(slug)
    month.value = null
    statusFilter.value = null
    newInvoiceDialog.value = false
    $q.notify({ type: 'positive', message: 'Cobrança criada!' })
  } catch {
    $q.notify({ type: 'negative', message: 'Erro ao criar cobrança.' })
  } finally {
    savingInvoice.value = false
  }
}

onMounted(() => {
  loadInvoices()
  loadOverview()
})
</script>

<style scoped>
h2 { font-size: 19px; margin: 26px 0 14px; font-weight: 750; line-height: 1.3; }
.records article { display: grid; grid-template-columns: 1.5fr 1fr 1fr auto; gap: 20px; align-items: center; padding: 17px 22px; overflow-wrap: anywhere; }
.records article + article { border-top: 1px solid var(--kr-line); }
.records article a { color: var(--kr-wine); font-weight: 700; text-decoration: none; }
.records article small { display: block; margin-top: 5px; color: var(--kr-muted); }
.records .q-btn { min-height: 44px; }
@media (max-width: 820px) {
  .records article { grid-template-columns: 1fr 1fr; padding: 14px; gap: 12px; }
  .records .q-btn { padding-inline: 4px; }
}
</style>
