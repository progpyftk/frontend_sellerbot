<template>
  <q-page>
    <div class="kr-wrap">
      <div v-if="slug" class="back">
        <router-link :to="backTo"><q-icon name="arrow_back" /> {{ backTo.query?.visao === 'faturas' || backTo.query?.cliente ? 'Faturas' : 'Pagamentos' }}</router-link>
        <router-link v-if="account" :to="{ name:'krivus-client', params:{slug} }">Ver jornada <q-icon name="north_east" /></router-link>
      </div>
      <div v-if="clientsFailed" role="alert" class="q-mb-md">Clientes indisponíveis.
        <q-btn flat no-caps color="primary" label="Recarregar clientes" @click="loadClients" />
      </div>
      <q-skeleton v-else-if="slug && loadingClients" height="180px" />
      <SbEmptyState v-else-if="slug && !account" class="kr-surface" title="Cliente não encontrado" message="Volte à lista de pagamentos e escolha outro cliente." />
      <template v-if="!slug || (account && !clientsFailed && !loadingClients)">
        <div class="kr-heading">
          <div v-if="account" class="identity">
            <KrivusPaymentLogo :client="account" />
            <div>
              <h1>{{ account.nome }}</h1>
              <p>Extrato de pagamentos<span v-if="Number(account.mensalidade) && invoices.length"> {{ formatCurrency(account.mensalidade) }}/mês · Dia {{ account.dia_vencimento }}</span></p>
            </div>
          </div>
          <div v-else><h1>Cobranças</h1><p>Acompanhe os vencimentos e registre o que já recebeu.</p></div>
          <div class="billing-tools">
            <q-btn outline color="primary" no-caps label="Gerar mensalidades" icon="date_range"
              :disable="loadingClients || clientsFailed || !clientOptions.length" @click="cycle.open(month, slug || route.query.cliente)" />
            <q-btn color="primary" no-caps label="Nova cobrança" icon="add" unelevated @click="openNewInvoice" />
          </div>
        </div>
        <template v-if="!slug">
          <h2>Totais da carteira</h2>
          <div class="totals kr-surface" v-if="overview">
            <div v-for="total in totals" :key="total.label" :class="total.tone">
              <span><q-icon :name="total.icon" size="19px" /> {{ total.label }}</span>
              <strong>{{ formatCurrency(total.amount) }}</strong>
            </div>
          </div>
          <q-skeleton v-else-if="loadingOverview" height="104px" />
          <div v-else role="alert">Totais indisponíveis. <q-btn flat no-caps color="primary" label="Recarregar" @click="loadOverview" /></div>
          <nav class="views" aria-label="Visualização de cobranças">
            <router-link :to="{name:'krivus-billing'}" :class="{active:byClient}"><q-icon name="groups" /> Por cliente</router-link>
            <router-link :to="{name:'krivus-billing',query:{visao:'faturas'}}" :class="{active:!byClient}"><q-icon name="receipt_long" /> Faturas</router-link>
          </nav>
        </template>
        <q-skeleton v-if="loadingInvoices || (byClient && loadingClients)" height="120px" />
        <SbEmptyState v-else-if="failed" variant="error" title="Não foi possível consultar as faturas">
          <template #action><q-btn flat no-caps color="primary" label="Tentar novamente" @click="loadInvoices" /></template>
        </SbEmptyState>
        <KrivusPaymentList v-else-if="byClient && !clientsFailed" :clients="clients" :invoices="invoices" />
        <template v-else-if="!byClient">
          <KrivusPaymentSummary v-if="account" :client="account" :invoices="invoices" :month="month" :status="statusFilter"
            @month="value => selectHistory({ period: value })" @filter="value => selectHistory({ status: value })"
            @focus="id => selectHistory({ id })" @begin="Number(account.mensalidade) ? cycle.open(null, slug) : openNewInvoice()" />
          <div class="section-heading">
            <h2 ref="history" tabindex="-1">{{ slug ? 'Histórico de pagamentos' : 'Faturas' }}</h2>
            <span v-if="invoices.length" aria-live="polite">{{ filtered.length }} de {{ invoices.length }}</span>
            <q-btn v-if="hasFilters" flat dense no-caps icon="filter_alt_off" color="primary" class="q-ml-auto"
              label="Limpar filtros" @click="clearFilters" />
          </div>
          <div v-if="invoices.length || hasFilters" class="kr-filters">
            <q-select v-if="!slug" :model-value="route.query.cliente" :options="clientOptions" dense outlined emit-value map-options
              :loading="loadingClients" label="Cliente" clearable @update:model-value="setClient">
              <template #no-option><q-item><q-item-section>{{ clientListMessage }}</q-item-section></q-item></template>
            </q-select>
            <q-input v-model="term" type="search" dense outlined clearable label="Buscar no histórico" maxlength="120">
              <template #prepend><q-icon name="search" size="18px" /></template>
              <q-tooltip>Busque por descrição, número da nota, valor ou vencimento.</q-tooltip>
            </q-input>
            <q-select v-model="statusFilter" :options="statusOptions" dense outlined emit-value map-options clearable label="Situação" />
            <q-input v-model="month" dense outlined clearable type="month" label="Competência" stack-label />
            <q-btn v-if="route.query.invoice" outline no-caps color="primary" label="Ver outras faturas" @click="setClient(route.query.cliente)" />
          </div>
          <div v-if="slug && !invoices.length && !hasFilters" class="kr-surface empty-history">
            <q-icon name="receipt_long" size="27px" />
            <div><b>Nenhum lançamento para {{ account.nome }}</b><small>As cobranças, os pagamentos e os recibos deste cliente ficarão aqui.</small></div>
          </div>
          <SbEmptyState v-else-if="!filtered.length" class="kr-surface" title="Nenhuma cobrança encontrada"
            :message="hasFilters ? 'Confira a busca, a competência e a situação.' : slug ? 'Ainda não há faturas para este cliente.' : 'Não há faturas registradas na carteira.'">
            <template #action>
              <q-btn v-if="hasFilters" flat no-caps color="primary" label="Ver todas as faturas" @click="clearFilters" />
              <q-btn v-else flat no-caps color="primary" label="Cadastrar primeira cobrança" @click="openNewInvoice" />
            </template>
          </SbEmptyState>
          <div v-else>
            <p v-if="hasFilters && statusFilter !== 'cancelado'" class="subtotal" role="status">
              <template v-if="filteredBalance.open">Em aberto <strong>{{ formatCurrency(filteredBalance.open) }}</strong></template>
              <template v-if="filteredBalance.received">Recebido <strong>{{ formatCurrency(filteredBalance.received) }}</strong></template>
            </p>
            <KrivusInvoiceList :invoices="filtered" :detail="!!slug" :paying="paying" :downloading="downloading"
              :status-options="statusOptions" @pay="confirmPayment" @receipt="receipt" @action="(row, action) => actions.open(row, action)" />
          </div>
        </template>
      </template>
    </div>
    <KrivusBillingCycle ref="cycle" :locked="!!slug" :clients="clientOptions" @saved="showCreated" />
    <KrivusInvoiceActions ref="actions" @saved="refresh" />
    <q-dialog v-model="paymentDialog" :persistent="paying" aria-labelledby="payment-title">
      <q-card class="invoice-dialog">
        <q-form v-if="paymentInvoice" @submit="registerPayment">
          <q-card-section class="invoice-fields">
            <h2 id="payment-title" class="text-h6 q-ma-none">Confirmar recebimento</h2>
            <div class="preview">
              <div>
                <b>{{ paymentInvoice.client_nome }}</b>
                <small>{{ paymentInvoice.tipo === 'setup' ? 'Implantação' : 'Mensalidade' }} · {{ formatMonth(paymentInvoice.competencia) }}</small>
                <small v-if="paymentInvoice.descricao">{{ paymentInvoice.descricao }}</small>
                <small>Vencimento · {{ formatDate(paymentInvoice.data_vencimento) }}</small>
              </div>
              <strong>{{ formatCurrency(paymentInvoice.valor) }}</strong>
            </div>
            <q-input v-model="paidOn" type="date" autofocus stack-label outlined label="Data do pagamento"
              aria-required="true" :max="today" lazy-rules hide-bottom-space @update:model-value="paymentError = ''"
              :rules="[v => !!v || 'Informe a data do pagamento.', v => v <= today || 'Escolha hoje ou uma data anterior.']" />
            <small>Confirme o valor integral recebido. A data define em qual mês o pagamento entra nos totais.</small>
            <p v-if="paymentError" role="alert" class="text-negative q-ma-none">{{ paymentError }}</p>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" :disable="paying" v-close-popup />
            <q-btn unelevated no-caps color="positive" label="Marcar pago" type="submit" :loading="paying" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
    <q-dialog v-model="newInvoiceDialog" :persistent="savingInvoice" aria-labelledby="new-invoice-title">
      <q-card class="invoice-dialog">
        <q-form @submit="saveInvoice" @input="invoiceError = ''">
          <q-card-section class="row items-center justify-between q-pb-none">
            <h2 id="new-invoice-title" class="text-h6 q-ma-none">Nova cobrança</h2>
            <q-btn flat round dense icon="close" aria-label="Fechar cobrança" :disable="savingInvoice" v-close-popup />
          </q-card-section>
          <q-card-section class="invoice-fields">
            <q-select v-model="newInvoice.client_slug" :readonly="!!slug || savingInvoice" :options="clientOptions" :loading="loadingClients"
              emit-value map-options label="Cliente" outlined autofocus lazy-rules hide-bottom-space
              :rules="[v => clientOptions.some(c => c.value === v) || 'Escolha um cliente da carteira.']">
              <template #no-option><q-item><q-item-section>{{ clientListMessage }}</q-item-section></q-item></template>
            </q-select>
            <div v-if="!clientOptions.length && !loadingClients" role="status">{{ clientListMessage }}
              <q-btn v-if="clientsFailed" flat no-caps color="primary" label="Tentar novamente" @click="loadClients" />
              <q-btn v-else flat no-caps color="primary" label="Ir à carteira" :to="{ name: 'krivus-overview' }" />
            </div>
            <q-select v-model="newInvoice.tipo" :readonly="savingInvoice" :options="invoiceTypes" emit-value map-options label="Tipo de cobrança" outlined />
            <div v-if="newInvoice.tipo === 'mensalidade' && selectedClient" class="contract-note">
              <span v-if="loadingFee" role="status">Conferindo o valor deste mês…</span>
              <b v-else-if="monthFee">Mensalidade fixa de {{ formatCurrency(monthFee) }}</b>
              <b v-else>Sem mensalidade cadastrada</b>
              <span v-if="selectedClient.dia_vencimento"> · Vence no dia {{ selectedClient.dia_vencimento }} do mês seguinte.</span>
              <small v-if="outsideContract" role="alert" class="text-negative">Este mês está fora da vigência do contrato. Escolha outra competência.</small>
              <small v-else-if="checkAmount" role="status">O contrato não cobre o mês inteiro. Confira a vigência e informe o valor proporcional.</small>
            </div>
            <KrivusInstallments v-if="split" v-model="installments" :readonly="savingInvoice" />
            <template v-else>
              <div class="dates">
                <q-input v-model="newInvoice.competencia" label="Competência" type="month" outlined stack-label
                  lazy-rules hide-bottom-space :rules="[v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) || 'Informe o mês faturado.']" />
                <q-input v-model="newInvoice.data_vencimento" label="Vencimento" type="date" outlined stack-label
                  lazy-rules hide-bottom-space :rules="[v => !!v || 'Informe o vencimento.']" />
              </div>
              <div v-if="duplicate" class="duplicate" role="alert">
                Já existe uma mensalidade de {{ formatCurrency(duplicate.valor) }} nesta competência.
                <q-btn flat no-caps color="primary" label="Ver cobrança" @click="showDuplicate" />
              </div>
              <q-input v-model="newInvoice.valor" label="Valor da cobrança" prefix="R$" inputmode="decimal" placeholder="0,00"
                outlined lazy-rules hide-bottom-space :rules="[() => amount > 0 || 'Use um valor positivo de até 8 dígitos e 2 casas decimais.']" />
              <div class="preview" aria-live="polite">
                <div>
                  <span>Total a cobrar</span>
                  <small v-if="!newInvoice.data_vencimento">Sem vencimento</small>
                  <small v-else-if="newInvoice.data_vencimento < today" class="text-negative">Em atraso desde {{ formatDate(newInvoice.data_vencimento) }}</small>
                  <small v-else>Vence em {{ formatDate(newInvoice.data_vencimento) }}</small>
                </div>
                <strong>{{ amount > 0 ? formatCurrency(amount) : '—' }}</strong>
              </div>
            </template>
            <p v-if="invoiceError" class="text-negative q-ma-none" role="alert">{{ invoiceError }}</p>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" :disable="savingInvoice" v-close-popup />
            <q-btn unelevated no-caps color="primary" :label="split ? 'Criar 2 parcelas' : 'Criar cobrança'" :disable="outsideContract || !!duplicate || !clientOptions.length" :loading="savingInvoice" type="submit" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, inject, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import KrivusInstallments from 'src/components/krivus/KrivusInstallments.vue'
import KrivusBillingCycle from 'src/components/krivus/KrivusBillingCycle.vue'
import KrivusInvoiceActions from 'src/components/krivus/KrivusInvoiceActions.vue'
import { balance, formatDate, formatMonth, formatCurrency } from 'src/components/krivus/billing'
import { feeFor } from 'src/components/krivus/contract'
import KrivusService from 'src/services/KrivusService'
import { downloadPdf } from 'src/components/krivus/downloadPdf'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import { apiError, datesFromToday, readAmount } from 'src/components/krivus/journey'
import KrivusInvoiceList from 'src/components/krivus/KrivusInvoiceList.vue'
import { normalizeSearch } from 'src/utils/krivusVariables'
import KrivusPaymentLogo from 'src/components/krivus/KrivusPaymentLogo.vue'
import KrivusPaymentList from 'src/components/krivus/KrivusPaymentList.vue'
import KrivusPaymentSummary from 'src/components/krivus/KrivusPaymentSummary.vue'


const $q = useQuasar()

const cycle = ref(null)
const actions = ref(null)
const invoices = ref([])
const overview = ref(null)
const { clients, loading: loadingClients, failed: clientsFailed, loadClients, loadAlerts } = inject('krivus-portfolio')
const route = useRoute()
const router = useRouter()
// O layout remonta esta página ao mudar o cliente. Ações pendentes mantêm o escopo original.
const slug = route.params.slug || null
const account = computed(() => slug && clients.value.find(c => c.slug === slug))
const history = ref(null)
const byClient = computed(() => !slug && !route.query.cliente && !route.query.invoice && route.query.visao !== 'faturas')

const list = inject('krivus-payment-list')
const backTo = list.from
const month = slug ? ref(null) : list.month
const term = slug ? ref('') : list.term
const needle = computed(() => normalizeSearch(term.value).replace(/^r\$\s*/, ''))
const failed = ref(false)
const paying = ref(false)
const paymentDialog = ref(false)
const paymentInvoice = ref(null)
const paymentError = ref('')
const paidOn = ref('')
const today = ref('')
const loadingInvoices = ref(true)
const loadingOverview = ref(true)
const statusFilter = slug ? ref(null) : list.status
const newInvoiceDialog = ref(false)
const savingInvoice = ref(false)
const newInvoice = ref({})
const invoiceError = ref('')
const downloading = ref(null)
const invoiceTypes = [
  { label: 'Implantação', value: 'setup' },
  { label: 'Implantação em 2 parcelas', value: 'split' },
  { label: 'Mensalidade de gestão contínua', value: 'mensalidade' },
]
const totals = computed(() => [
  { label: 'Pendente', amount: overview.value.pendente_total, icon: 'schedule', tone: 'pending' },
  { label: 'Em atraso', amount: overview.value.atrasado_total, icon: 'event_busy', tone: 'overdue' },
  { label: 'Recebido no mês', amount: overview.value.recebido_mes_total, icon: 'check_circle_outline', tone: 'received' },
])
const clientListMessage = computed(() => loadingClients.value ? 'Carregando clientes…'
  : clientsFailed.value ? 'Não foi possível carregar os clientes.' : 'Cadastre um cliente na carteira para criar uma cobrança.')
const hasFilters = computed(() => (!slug && route.query.cliente) || route.query.invoice || month.value || statusFilter.value || needle.value)
const split = computed(() => newInvoice.value.tipo === 'split')
const installments = ref({})
const amount = computed(() => readAmount(newInvoice.value.valor))

const clientOptions = computed(() => clients.value.filter(c => !slug || c.slug === slug).map(c => ({ label: c.nome, value: c.slug })))

const statusOptions = [
  { label: 'Pendente', value: 'pendente' },
  { label: 'Pago', value: 'pago' },
  { label: 'Atrasado', value: 'atrasado' },
  { label: 'Cancelado', value: 'cancelado' },
]

const filtered = computed(() => invoices.value.filter(invoice =>
  (slug || !route.query.cliente || invoice.client_slug === route.query.cliente)
    && (!route.query.invoice || String(invoice.id) === route.query.invoice)
    && (!month.value || invoice.competencia?.startsWith(month.value))
    && (!statusFilter.value || statusFilter.value === invoice.status)
    && (!needle.value || normalizeSearch([
      invoice.client_nome, invoice.tipo === 'setup' ? 'Implantação' : 'Mensalidade', invoice.descricao,
      invoice.nf_numero, invoice.motivo_cancelamento, formatDate(invoice.data_vencimento),
      formatDate(invoice.data_pagamento), formatMonth(invoice.competencia),
      formatCurrency(invoice.valor).replace(/\s/g, ' '), invoice.valor, String(invoice.valor).replace('.', ','),
    ].join(' ')).includes(needle.value))
))

const filteredBalance = computed(() => balance(filtered.value))

function refresh() {
  return Promise.all([loadInvoices(), loadOverview(), loadAlerts()])
}

function showCreated(slug, period = null) {
  setClient(slug)
  term.value = ''
  month.value = period
  statusFilter.value = null
  return refresh()
}

function clearFilters() {
  term.value = ''
  month.value = null
  statusFilter.value = null
  setClient(null)
}

function setClient(selected) {
  if (slug) router.replace({ name: 'krivus-payments', params: { slug } })
  else router.replace({ name: 'krivus-billing', query: { visao: 'faturas', cliente: selected || undefined } })
}

async function selectHistory({ period = null, status = null, id }) {
  term.value = ''
  month.value = period
  statusFilter.value = status
  await router.replace({ name: 'krivus-payments', params: { slug }, query: { invoice: id } })
  await nextTick()
  history.value?.focus({ preventScroll: true })
  history.value?.scrollIntoView({ block: $q.screen.lt.md ? 'start' : 'nearest' })
}

async function loadInvoices() {
  loadingInvoices.value = true
  try {
    failed.value = false
    const { data } = slug ? await KrivusService.getInvoices(encodeURIComponent(slug)) : await KrivusService.getAllInvoices()
    invoices.value = slug ? data.filter(row => row.client_slug === slug).sort((a,b) =>
      b.competencia.localeCompare(a.competencia) || b.data_vencimento.localeCompare(a.data_vencimento)) : data
  } catch {
    failed.value = true
  } finally {
    loadingInvoices.value = false
  }
}

async function loadOverview() {
  if (slug) return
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
  paymentInvoice.value = invoice
  today.value = datesFromToday()[0].value
  paidOn.value = today.value
  paymentError.value = ''
  paymentDialog.value = true
}

async function registerPayment() {
  if (paying.value || !paidOn.value || paidOn.value > today.value) return
  paying.value = true
  paymentError.value = ''
  const { client_slug, id } = paymentInvoice.value
  try {
    await KrivusService.markInvoicePaid(client_slug, id, paidOn.value)
    paymentDialog.value = false
    $q.notify({ type: 'positive', timeout: 1800, message: 'Pagamento registrado em ' + formatDate(paidOn.value) + '.' })
    await refresh()
  } catch (e) {
    paymentError.value = apiError(e, 'Não foi possível registrar o pagamento. Confira a data e tente novamente.')
  } finally {
    paying.value = false
  }
}

async function receipt(invoice) {
  if (downloading.value) return
  downloading.value = invoice.id
  try {
    const { client_slug:slug, documento_recibo:id } = invoice
    const { data } = await KrivusService.getDocument(slug, id)
    if (data.status !== 'finalizado' || data.arquivado || data.tipo !== 'recibo_pagamento') {
      $q.dialog({
        title:'Confira o recibo',
        message:'O recibo não está finalizado no acervo atual. Revise o documento antes de baixar.',
        ok:{ label:'Revisar no acervo', noCaps:true },
        cancel:{ label:'Voltar', flat:true, noCaps:true },
      }).onOk(() => router.push({ name:'krivus-client', params:{ slug }, query:{ aba:'documentos', recibo:id } }))
      return
    }
    await downloadPdf(slug, id, 'recibo-' + invoice.id)
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível baixar o recibo.' })
  } finally {
    downloading.value = null
  }
}

const selectedClient = computed(() => clients.value.find(c => c.slug === newInvoice.value.client_slug))
// Reajuste e aditivo mudam o valor por mês: a sugestão vem do contrato, não do valor de hoje.
const contracts = ref({})
const loadingFee = ref(false)
const monthFee = computed(() => {
  const client = selectedClient.value
  if (!client) return 0
  const contract = contracts.value[client.slug]
  return contract ? feeFor(contract, newInvoice.value.competencia || '') : Number(client.mensalidade)
})
async function loadFee(client) {
  if (!client || contracts.value[client.slug]) return
  loadingFee.value = true
  try {
    const { data } = await KrivusService.getContract(client.slug)
    contracts.value = { ...contracts.value, [client.slug]: data }
  } catch {
    if (client.slug === newInvoice.value.client_slug) invoiceError.value = 'Não foi possível conferir reajustes. Confira o valor na aba Contrato.'
  } finally {
    loadingFee.value = false
  }
}
const duplicate = computed(() => {
  const { tipo, competencia, client_slug } = newInvoice.value
  if (tipo !== 'mensalidade' || failed.value || loadingInvoices.value) return null
  return invoices.value.find(i => i.client_slug === client_slug && i.tipo === tipo &&
    i.status !== 'cancelado' && i.competencia === competencia + '-01')
})

function showDuplicate() {
  const { client_slug, id } = duplicate.value
  newInvoiceDialog.value = false
  term.value = ''
  month.value = null
  statusFilter.value = null
  if (slug) selectHistory({ id })
  else router.replace({ query: { cliente: client_slug, invoice: id } })
}

const outsideContract = computed(() => {
  const client = selectedClient.value
  const { competencia, tipo } = newInvoice.value
  if (!client || !competencia || tipo !== 'mensalidade') return false
  return !!((client.data_inicio && competencia < client.data_inicio.slice(0, 7)) ||
    (client.data_fim && competencia > client.data_fim.slice(0, 7)))
})

// A cobrança manual não recalcula meses parciais. Evite sugerir o valor integral nesses casos.
const checkAmount = computed(() => {
  const client = selectedClient.value
  const period = newInvoice.value.competencia
  if (!client || !period) return false
  const [year, month] = period.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return client.data_inicio > period + '-01' || (client.data_fim && client.data_fim < period + '-' + lastDay)
})

watch([selectedClient, () => newInvoice.value.tipo, () => newInvoice.value.competencia, monthFee], ([client, type, month, fee], [, lastType]) => {
  invoiceError.value = ''
  if (type === 'mensalidade') {
    loadFee(client)
    newInvoice.value.valor = !checkAmount.value && fee > 0 ? fee.toFixed(2).replace('.', ',') : ''
    if (client?.dia_vencimento && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      const [year, number] = month.split('-').map(Number)
      newInvoice.value.data_vencimento = new Date(Date.UTC(year, number, client.dia_vencimento)).toISOString().slice(0, 10)
    }
  } else if (lastType === 'mensalidade') {
    newInvoice.value.valor = ''
    newInvoice.value.data_vencimento = datesFromToday()[2].value
  }
})

function openNewInvoice() {
  const [current, , due] = datesFromToday()
  today.value = current.value
  invoiceError.value = ''
  contracts.value = {}
  installments.value = { descricao: 'Implantação', valor: '', vencimento_assinatura: '', vencimento_entrega: '' }
  newInvoice.value = {
    client_slug: slug || route.query.cliente || null,
    tipo: 'setup',
    competencia: month.value || today.value.slice(0, 7),
    data_vencimento: due.value,
    valor: '',
  }
  newInvoiceDialog.value = true
}

async function saveInvoice() {
  if (savingInvoice.value || outsideContract.value || duplicate.value || (!split.value && !amount.value)) return
  invoiceError.value = ''
  savingInvoice.value = true
  try {
    const { client_slug: slug, ...payload } = newInvoice.value
    if (split.value) {
      const { valor, ...fields } = installments.value
      await KrivusService.createInstallments(slug, { ...fields, valor_total: readAmount(valor).toFixed(2) })
    } else {
      await KrivusService.createInvoice(slug, { ...payload, competencia: payload.competencia + '-01', valor: amount.value.toFixed(2) })
    }
    newInvoiceDialog.value = false
    $q.notify({ type: 'positive', message: split.value ? 'Duas parcelas criadas.' : 'Cobrança criada.' })
    await showCreated(slug)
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
.empty-history { padding: 24px; display: flex; align-items: center; gap: 14px; overflow-wrap: anywhere; }
.empty-history .q-icon { color: var(--kr-muted); }
.back, .identity, .views, .back a, .views a { display: flex; align-items: center; gap: 8px; }
.back { justify-content: space-between; margin-bottom: 15px; }
.back a, .views a { color: var(--kr-muted); font-weight: 700; text-decoration: none; min-height: 40px; }
.back a:hover, .back a:last-child { color: var(--kr-wine); }
.back .q-icon, .views .q-icon { font-size: 19px; }
.identity { gap: 16px; overflow-wrap: anywhere; }
@media(min-width:671px) { .identity p span::before { content: ' ·'; } }
.views { margin: 22px 0; border-bottom: 1px solid var(--kr-line); gap: 24px; }
.views a { border-bottom: 3px solid transparent; padding: 9px 4px; margin-bottom: -1px; }
.views a:hover, .views a.active { color: var(--kr-wine); border-color: currentColor; }
.section-heading h2 { scroll-margin-top: 86px; }
@media (max-width: 670px) {
  .identity { gap: 10px; }
  .identity p span { display: block; font-size: 13px; }
}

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
.subtotal { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: var(--kr-muted); }
.subtotal strong { color: var(--kr-ink); font-variant-numeric: tabular-nums; }
small { display:block; margin-top:5px; }
.billing-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
@media (max-width: 670px) { .billing-tools, .billing-tools .q-btn { width: 100%; } }
.invoice-dialog { width: min(520px, 95vw); color: #10283a; }
.invoice-dialog .q-card__actions { position: sticky; bottom: 0; background: white; z-index: 1; }
.invoice-fields { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; overflow-wrap: anywhere; }
.contract-note, .duplicate { border-left: 3px solid #a41e55; padding: 3px 12px; font-size: 13px; }
.duplicate { background: #fff2f7; border-radius: 0 8px 8px 0; padding-block: 10px; }
.duplicate .q-btn { display: block; padding-inline: 0; }
.dates { display: grid; gap: 12px; grid-template-columns: repeat(2,minmax(0, 1fr)); align-items: start; }
.preview { background: #f5f7fa; display: flex; align-items: center; justify-content: space-between; padding: 15px; gap: 10px; border-radius: 12px; flex-wrap: wrap; }
.preview strong { color: #087968; margin: 0; }
@media (max-width: 670px) {
  .totals { grid-template-columns: 1fr; padding: 2px 15px; }
  .totals > div { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 0; flex-wrap: wrap; }
  .totals > div + div { border-left: 0; border-top: 1px solid var(--kr-line); }
  .totals strong { font-size: 17px; margin: 0; }
}
@media (max-width: 480px) {
  .dates { grid-template-columns: 1fr; }
}
</style>
