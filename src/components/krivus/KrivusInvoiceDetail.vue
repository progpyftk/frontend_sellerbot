<template>
  <q-dialog v-model="visible" position="right" aria-labelledby="invoice-title" @hide="activeId = null">
    <q-card v-if="invoice" class="sheet" tabindex="-1" data-autofocus @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
      <header>
        <div>
          <small>{{ invoice.client_nome }}</small>
          <h2 id="invoice-title">Detalhes da fatura</h2>
        </div>
        <q-btn round flat icon="close" aria-label="Fechar detalhes" v-close-popup />
      </header>
      <div ref="body" class="body">
        <div class="ticket" :key="invoice.id" aria-live="polite">
          <div class="line">
            <span>{{ invoice.tipo === 'setup' ? 'Implantação' : 'Mensalidade' }}</span>
            <span class="state" :class="invoice.status">{{ status }}</span>
          </div>
          <strong>{{ formatCurrency(invoice.valor) }}</strong>
          <span>Competência de {{ formatMonth(invoice.competencia) }}</span>
          <p v-if="invoice.descricao">{{ invoice.descricao }}</p>
          <div class="dates">
            <span>Vencimento<b>{{ formatDate(invoice.data_vencimento) }}</b></span>
            <span v-if="invoice.data_pagamento">Pagamento<b>{{ formatDate(invoice.data_pagamento) }}</b></span>
            <span v-else-if="open">Situação<b>{{ timing }}</b></span>
          </div>
        </div>
        <section v-if="invoice.motivo_cancelamento" class="reason">
          <b>Motivo do cancelamento</b>
          <p>{{ invoice.motivo_cancelamento }}</p>
        </section>
        <h3>Documentos</h3>
        <button class="file" @click="act('note')">
          <q-icon name="description" />
          <span>Nota fiscal
            <small v-if="invoice.nf_numero">Nº {{ invoice.nf_numero }}<template v-if="invoice.nf_emitida_em"> · {{ formatDate(invoice.nf_emitida_em) }}</template></small>
            <small v-else>{{ invoice.documento_nf ? 'Arquivo vinculado' : 'Registrar nota já emitida' }}</small>
          </span>
          <q-icon name="chevron_right" />
        </button>
        <button v-if="invoice.documento_recibo" class="file" :disabled="!!downloading" @click="$emit('receipt', invoice)">
          <q-icon name="receipt_long" />
          <span>Recibo de pagamento<small>{{ downloading ? 'Conferindo recibo…' : 'Baixar ou revisar no acervo' }}</small></span>
          <q-icon name="download" />
        </button>
        <div v-if="open" class="actions">
          <q-btn no-caps color="positive" unelevated icon="check_circle_outline" label="Marcar pago" @click="act('pay')" />
          <q-btn no-caps flat color="negative" label="Cancelar cobrança" @click="act('cancel')" />
        </div>
      </div>
      <footer v-if="invoices.length > 1">
        <q-btn outline no-caps icon="chevron_left" aria-label="Fatura anterior" :disable="index <= 0" @click="step(-1)" />
        <span aria-live="polite">Fatura {{ index + 1 }} de {{ invoices.length }}</span>
        <q-btn outline no-caps icon="chevron_right" aria-label="Próxima fatura" :disable="index >= invoices.length - 1" @click="step(1)" />
      </footer>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { formatCurrency, formatDate, formatMonth } from './billing'
import { datesFromToday } from './journey'

const props = defineProps({ invoices: Array, statusOptions: Array, downloading: Number })
const emit = defineEmits(['pay','receipt','action'])
const visible = ref(false)
const activeId = ref(null)
const body = ref(null)
const index = computed(() => props.invoices.findIndex(item => item.id === activeId.value))
const invoice = computed(() => props.invoices[index.value])
const status = computed(() => props.statusOptions.find(s => s.value === invoice.value.status)?.label || invoice.value.status)
const open = computed(() => ['pendente','atrasado'].includes(invoice.value.status))
const timing = computed(() => {
  const due = invoice.value.data_vencimento
  const today = datesFromToday()[0].value
  const days = (Date.parse(due) - Date.parse(today)) / 86400000
  if (days === 0) return 'Vence hoje'
  if (days === 1) return 'Vence amanhã'
  if (days === -1) return 'Venceu ontem'
  return days < 0 ? Math.abs(days) + ' dias em atraso' : 'Vence em ' + days + ' dias'
})

function show(row) {
  activeId.value = row.id
  visible.value = true
}
function step(delta) {
  const next = props.invoices[index.value + delta]
  if (!next) return
  activeId.value = next.id
  body.value?.scrollTo(0, 0)
}
function act(action) {
  const row = invoice.value
  visible.value = false
  if (action === 'pay') emit('pay', row)
  else emit('action', row, action)
}

defineExpose({ show })
</script>

<style scoped>
.sheet { display: flex; flex-direction: column; width: min(460px,100vw); height: 100dvh; color: #11283c; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
header,footer,.line,.dates { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
header,footer { padding: 18px 22px; flex: none; }
header { border-bottom: 1px solid #e2e8ee; }
h2 { margin: 2px 0 0; font-size: 23px; font-weight: 800; letter-spacing: -.04em; line-height: 1.25; }
.body { padding: 22px; flex: 1; overflow: auto; }
.ticket { padding: 20px; border-radius: 17px; background: linear-gradient(120deg,#0e263a,#184553); color: #e6f4f8; }
.line { flex-wrap: wrap; font-weight: 700; }
.state { padding: 4px 10px; border-radius: 8px; font-size: 12px; background: #ecf0f4; color: #334d5c; }
.pago { color: #065b4e; background: #cef5e8; }
.atrasado { color: #9e1549; background: #ffe4ee; }
.pendente { color: #724411; background: #ffedc6; }
strong { display: block; margin: 14px 0 3px; font-size: clamp(27px,7vw,38px); color: white; font-weight: 800; letter-spacing: -.045em; line-height: 1.25; }
.dates { border-top: 1px dashed #badce065; padding-top: 15px; margin-top: 20px; flex-wrap: wrap; font-size: 13px; }
.dates b { display: block; color: white; font-size: 15px; }
p { margin: 6px 0 0; }
.reason { padding: 14px; background: #f4f7fa; margin-top: 15px; border-radius: 12px; }
h3 { font-size: 17px; line-height: 1.4; font-weight: 750; margin: 24px 0 12px; }
.file { display: grid; width: 100%; grid-template-columns: auto 1fr auto; align-items: center; gap: 13px; padding: 13px; margin: 8px 0; text-align: left; font: inherit; font-weight: 700; color: inherit; background: #fff; cursor: pointer; border: 1px solid #dae3eb; border-radius: 12px; }
.file:hover,.file:focus-visible { background: #fff5f8; border-color: #cf8ca8; }
.file .q-icon { color: #a41e55; font-size: 21px; }
small,footer { display: block; color: #526979; font-size: 13px; font-weight: 550; }
.actions { display: grid; gap: 6px; margin-top: 24px; }
.sheet .q-btn { min-height: 44px; }
footer { display: flex; border-top: 1px solid #e2e8ee; padding-bottom: max(16px,env(safe-area-inset-bottom)); }
@media(max-width:480px) { header,footer,.body { padding-inline: 14px; } .ticket { padding: 16px; } }
@media(prefers-reduced-motion:no-preference) {
  .ticket { animation: reveal .2s ease-out; }
  @keyframes reveal { from { opacity:.5; transform: translateY(4px); } }
}
</style>
