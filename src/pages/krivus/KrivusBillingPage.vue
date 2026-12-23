<template>
  <q-page>
    <div class="kr-wrap">
      <div class="kr-heading">
        <div><h1>Cobranças</h1><p>Faturas, vencimentos e recibos dos clientes</p></div>
        <q-btn color="primary" no-caps label="Nova cobrança" icon="add" unelevated @click="openNewInvoice" />
      </div>
      <h2>Totais da carteira</h2>
      <div class="totals kr-surface" v-if="overview">
        <div v-for="total in totals" :key="total.label" :class="total.tone">
          <span><q-icon :name="total.icon" size="19px" /> {{ total.label }}</span>
          <strong>{{ formatCurrency(total.amount) }}</strong>
        </div>
      </div>
      <q-skeleton v-else-if="loadingOverview" height="104px" />
      <div v-else role="alert">Totais indisponíveis. <q-btn flat no-caps color="primary" label="Recarregar" @click="loadOverview" /></div>
      <div class="section-heading">
        <h2>Faturas</h2>
        <span v-if="!loadingInvoices && !failed" aria-live="polite">{{ filtered.length }} de {{ invoices.length }}</span>
        <q-btn v-if="hasFilters" flat dense no-caps icon="filter_alt_off" color="primary" class="q-ml-auto"
          label="Limpar filtros" @click="clearFilters" />
      </div>
      <div class="kr-filters">
        <q-select :model-value="route.query.cliente" :options="clientOptions" dense outlined emit-value map-options
          :loading="loadingClients" label="Cliente" clearable @update:model-value="setClient">
          <template #no-option><q-item><q-item-section>{{ clientListMessage }}</q-item-section></q-item></template>
        </q-select>
        <q-select v-model="statusFilter" :options="statusOptions" dense outlined emit-value map-options clearable label="Situação" />
        <q-input v-model="month" dense outlined clearable type="month" label="Competência" stack-label />
        <q-btn v-if="route.query.invoice" outline no-caps color="primary" label="Ver outras faturas" @click="setClient(route.query.cliente)" />
      </div>
      <div v-if="clientsFailed" role="alert" class="q-mb-md">Clientes indisponíveis.
        <q-btn flat no-caps color="primary" label="Recarregar clientes" @click="loadClients" />
      </div>
      <q-skeleton v-if="loadingInvoices" height="120px" />
      <SbEmptyState v-else-if="failed" variant="error" title="Não foi possível consultar as faturas">
        <template #action><q-btn flat no-caps color="primary" label="Tentar novamente" @click="loadInvoices" /></template>
      </SbEmptyState>
      <SbEmptyState v-else-if="!filtered.length" class="kr-surface" title="Nenhuma cobrança encontrada"
        :message="invoices.length ? 'Confira o cliente, a competência e a situação.' : 'Não há faturas registradas na carteira.'" />
      <section v-else class="kr-surface records" aria-label="Faturas">
        <article v-for="invoice in filtered" :key="invoice.id">
          <div>
            <router-link :to="{ name: 'krivus-client', params: { slug: invoice.client_slug } }">
              {{ invoice.client_nome }}
            </router-link>
            <small>{{ invoice.tipo === 'setup' ? 'Implantação' : 'Mensalidade' }} · {{ formatMonth(invoice.competencia) }}</small>
          </div>
          <div><b>{{ formatCurrency(invoice.valor) }}</b><small>Vencimento · {{ formatDate(invoice.data_vencimento) }}</small></div>
          <div>
            <SbBadge :variant="statusVariant(invoice.status)">{{ statusOptions.find(s => s.value === invoice.status)?.label || invoice.status }}</SbBadge>
            <small v-if="invoice.data_pagamento">Pago em {{ formatDate(invoice.data_pagamento) }}</small>
          </div>
          <div class="actions">
            <q-btn v-if="['pendente','atrasado'].includes(invoice.status)" flat no-caps icon="check_circle_outline"
              color="positive" label="Marcar pago" :disable="!!paying" :loading="paying === invoice.id" @click="confirmPayment(invoice)" />
            <q-btn v-if="invoice.documento_recibo" flat no-caps icon="download" color="primary" label="Recibo"
              :disable="!!downloading" :loading="downloading === invoice.id" @click="receipt(invoice)" />
          </div>
        </article>
      </section>
    </div>
    <q-dialog v-model="newInvoiceDialog" :persistent="savingInvoice" aria-labelledby="new-invoice-title">
      <q-card class="invoice-dialog">
        <q-form @submit="saveInvoice" @input="invoiceError = ''">
          <q-card-section class="row items-center justify-between q-pb-none">
            <h2 id="new-invoice-title" class="text-h6 q-ma-none">Nova cobrança</h2>
            <q-btn flat round dense icon="close" aria-label="Fechar cobrança" :disable="savingInvoice" v-close-popup />
          </q-card-section>
          <q-card-section class="invoice-fields">
            <q-select v-model="newInvoice.client_slug" :options="clientOptions" :loading="loadingClients"
              emit-value map-options label="Cliente" outlined autofocus lazy-rules hide-bottom-space
              :rules="[v => clientOptions.some(c => c.value === v) || 'Escolha um cliente da carteira.']">
              <template #no-option><q-item><q-item-section>{{ clientListMessage }}</q-item-section></q-item></template>
            </q-select>
            <div v-if="!clientOptions.length && !loadingClients" role="status">{{ clientListMessage }}
              <q-btn v-if="clientsFailed" flat no-caps color="primary" label="Tentar novamente" @click="loadClients" />
              <q-btn v-else flat no-caps color="primary" label="Ir à carteira" :to="{ name: 'krivus-overview' }" />
            </div>
            <q-select v-model="newInvoice.tipo" :options="invoiceTypes" emit-value map-options label="Tipo de cobrança" outlined />
            <div class="dates">
              <q-input v-model="newInvoice.competencia" label="Competência" type="month" outlined stack-label
                lazy-rules hide-bottom-space :rules="[v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) || 'Informe o mês faturado.']" />
              <q-input v-model="newInvoice.data_vencimento" label="Vencimento" type="date" outlined stack-label
                lazy-rules hide-bottom-space :rules="[v => !!v || 'Informe o vencimento.']" />
            </div>
            <q-input v-model="newInvoice.valor" label="Valor da cobrança" prefix="R$" inputmode="decimal" placeholder="0,00"
              outlined lazy-rules hide-bottom-space :rules="[() => amount > 0 || 'Use um valor positivo de até 8 dígitos e 2 casas decimais.']" />
            <div class="preview" aria-live="polite">
              <div><span>Total a cobrar</span><small>{{ newInvoice.data_vencimento ? 'Vence em ' + formatDate(newInvoice.data_vencimento) : 'Sem vencimento' }}</small></div>
              <strong>{{ amount > 0 ? formatCurrency(amount) : '—' }}</strong>
            </div>
            <p v-if="invoiceError" class="text-negative q-ma-none" role="alert">{{ invoiceError }}</p>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" :disable="savingInvoice" v-close-popup />
            <q-btn unelevated no-caps color="primary" label="Criar cobrança" :loading="savingInvoice" type="submit" />
          </q-card-actions>
        </q-form>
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
import { apiError, datesFromToday } from 'src/components/krivus/journey'
import SbBadge from 'src/components/common/SbBadge.vue'


const $q = useQuasar()

const invoices = ref([])
const overview = ref(null)
const { clients, loading: loadingClients, failed: clientsFailed, loadClients, loadAlerts } = inject('krivus-portfolio')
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
const invoiceError = ref('')
const downloading = ref(null)
const invoiceTypes = [
  { label: 'Implantação', value: 'setup' },
  { label: 'Mensalidade de gestão contínua', value: 'mensalidade' },
]
const totals = computed(() => [
  { label: 'Pendente', amount: overview.value.pendente_total, icon: 'schedule', tone: 'pending' },
  { label: 'Em atraso', amount: overview.value.atrasado_total, icon: 'event_busy', tone: 'overdue' },
  { label: 'Recebido no mês', amount: overview.value.recebido_mes_total, icon: 'check_circle_outline', tone: 'received' },
])
const clientListMessage = computed(() => loadingClients.value ? 'Carregando clientes…'
  : clientsFailed.value ? 'Não foi possível carregar os clientes.' : 'Cadastre um cliente na carteira para criar uma cobrança.')
const hasFilters = computed(() => route.query.cliente || route.query.invoice || month.value || statusFilter.value)
const amount = computed(() => {
  const value = String(newInvoice.value.valor || '').trim()
  if (!/^(?:\d{1,8}(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,2})$/.test(value)) return null
  const number = Number(value.includes(',') ? value.replaceAll('.', '').replace(',', '.') : value)
  return number < 1e8 ? number : null
})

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

function clearFilters() {
  month.value = null
  statusFilter.value = null
  setClient(null)
}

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
    message: `Registrar hoje o pagamento de ${formatCurrency(invoice.valor)} de ${invoice.client_nome}, referente a ${formatMonth(invoice.competencia)}?`,
    cancel: { label: 'Cancelar', flat: true },
    ok: { label: 'Marcar pago' },
  }).onOk(async () => {
    paying.value = invoice.id
    try {
      await KrivusService.markInvoicePaid(invoice.client_slug, invoice.id)
      await Promise.all([loadInvoices(), loadOverview(), loadAlerts()])
      $q.notify({ type: 'positive', message: 'Pagamento registrado.' })
    } catch (e) {
      $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível registrar o pagamento.') })
    } finally {
      paying.value = null
    }
  })
}

async function receipt(invoice) {
  if (downloading.value) return
  downloading.value = invoice.id
  try {
    await downloadPdf(invoice.client_slug, invoice.documento_recibo, 'recibo-' + invoice.id)
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível baixar o recibo.' })
  } finally {
    downloading.value = null
  }
}

function openNewInvoice() {
  const [today, , due] = datesFromToday()
  invoiceError.value = ''
  newInvoice.value = {
    client_slug: route.query.cliente || null,
    tipo: 'setup',
    competencia: month.value || today.value.slice(0, 7),
    data_vencimento: due.value,
    valor: '',
  }
  newInvoiceDialog.value = true
}

async function saveInvoice() {
  if (savingInvoice.value || !amount.value) return
  invoiceError.value = ''
  savingInvoice.value = true
  try {
    const { client_slug: slug, ...payload } = newInvoice.value
    await KrivusService.createInvoice(slug, { ...payload, competencia: payload.competencia + '-01', valor: amount.value.toFixed(2) })
    await Promise.all([loadInvoices(), loadOverview(), loadAlerts()])
    setClient(slug)
    month.value = null
    statusFilter.value = null
    newInvoiceDialog.value = false
    $q.notify({ type: 'positive', message: 'Cobrança criada!' })
  } catch (e) {
    invoiceError.value = apiError(e, 'Não foi possível criar a cobrança. Confira os dados e tente novamente.')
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
.kr-wrap h2 { font-size: 19px; margin: 26px 0 14px; font-weight: 750; line-height: 1.3; }
.section-heading { display: flex; align-items: center; gap: 12px; margin: 26px 0 14px; flex-wrap: wrap; }
.section-heading h2 { margin: 0; }
.section-heading span, small { color: var(--kr-muted, #516575); font-size: 13px; }
.totals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 20px 0; }
.totals > div { padding: 0 clamp(14px, 2vw, 32px); }
.totals > div + div { border-left: 1px solid var(--kr-line); }
.totals span { display: flex; align-items: center; gap: 8px; font-weight: 650; color: var(--kr-muted); }
.totals strong, .preview strong { display: block; font-size: clamp(20px, 2vw, 28px); margin-top: 6px; letter-spacing: -.04em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.overdue { color: var(--kr-wine); }
.received { color: #087968; }
.totals .q-icon { color: var(--kr-ink); }
.overdue .q-icon { color: var(--kr-wine); }
.received .q-icon { color: #087968; }
.records article { display: grid; grid-template-columns: 1.4fr 1fr .8fr 154px; gap: 16px; align-items: center; padding: 18px 22px; overflow-wrap: anywhere; transition: background .18s; }
.records article:hover, .records article:focus-within { background: #f5f7fa; }
.records article + article { border-top: 1px solid var(--kr-line); }
.records article a { color: var(--kr-wine); font-weight: 750; text-decoration: none; }
.records article a:hover { text-decoration: underline; }
.records article b { font-variant-numeric: tabular-nums; }
small { display: block; margin-top: 5px; }
.actions { justify-self: end; }
.records .q-btn { min-height: 44px; padding-inline: 8px; }
.invoice-dialog { width: min(520px, 95vw); color: #10283a; }
.invoice-fields { display: grid; gap: 16px; }
.dates { display: grid; gap: 12px; grid-template-columns: repeat(2,minmax(0, 1fr)); align-items: start; }
.preview { background: #f5f7fa; display: flex; align-items: center; justify-content: space-between; padding: 15px; gap: 10px; border-radius: 12px; flex-wrap: wrap; }
.preview strong { color: #087968; margin: 0; }
@media (max-width: 820px) {
  .records article { grid-template-columns: 1fr 1fr; padding: 14px; gap: 12px; }
  .records .q-btn { padding-inline: 4px; }
}
@media (max-width: 670px) {
  .totals { grid-template-columns: 1fr; padding: 2px 15px; }
  .totals > div { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 0; flex-wrap: wrap; }
  .totals > div + div { border-left: 0; border-top: 1px solid var(--kr-line); }
  .totals strong { font-size: 17px; margin: 0; }
}
@media (max-width: 480px) { .dates { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .records article { transition: none; } }
</style>
