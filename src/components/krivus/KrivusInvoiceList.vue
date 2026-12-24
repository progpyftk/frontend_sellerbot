<template>
  <section class="kr-surface records" aria-label="Faturas">
    <article v-for="invoice in invoices" :key="invoice.id">
      <div>
        <router-link v-if="!detail" :to="{ name: 'krivus-payments', params: { slug: invoice.client_slug } }">
          {{ invoice.client_nome }}
        </router-link>
        <button class="inspect" :class="{ primary: detail }" type="button"
          :aria-label="'Detalhes da fatura de ' + invoice.client_nome + ' · ' + formatMonth(invoice.competencia) + ' · ' + formatCurrency(invoice.valor)"
          @click="panel.show(invoice)">
          {{ invoice.tipo === 'setup' ? 'Implantação' : 'Mensalidade' }} · {{ formatMonth(invoice.competencia) }}
          <q-icon name="chevron_right" size="17px" />
        </button>
        <small v-if="invoice.descricao">{{ invoice.descricao }}</small>
        <small v-if="invoice.nf_numero">Nota nº {{ invoice.nf_numero }}<template v-if="invoice.nf_emitida_em"> · {{ formatDate(invoice.nf_emitida_em) }}</template></small>
      </div>
      <div><b>{{ formatCurrency(invoice.valor) }}</b><small>Vencimento · {{ formatDate(invoice.data_vencimento) }}</small></div>
      <div>
        <SbBadge :variant="statusVariant(invoice.status)">{{ statusOptions.find(s => s.value === invoice.status)?.label || invoice.status }}</SbBadge>
        <small v-if="invoice.motivo_cancelamento">{{ invoice.motivo_cancelamento }}</small>
        <small v-if="invoice.data_pagamento">Pago em {{ formatDate(invoice.data_pagamento) }}</small>
      </div>
      <div class="actions">
        <q-btn v-if="['pendente','atrasado'].includes(invoice.status)" flat no-caps icon="check_circle_outline"
          color="positive" label="Marcar pago" :aria-label="'Marcar pago · ' + invoice.client_nome + ' · ' + formatCurrency(invoice.valor)"
          :disable="!!paying" @click="$emit('pay',invoice)" />
        <q-btn v-if="invoice.documento_recibo" flat no-caps color="primary" label="Recibo"
          :disable="!!downloading" :loading="downloading === invoice.id" @click="$emit('receipt',invoice)" />
        <q-btn v-if="!['pendente','atrasado'].includes(invoice.status)" flat no-caps color="primary"
          label="Nota fiscal" @click="$emit('action',invoice, 'note')" />
        <q-btn v-else flat round icon="more_horiz" :aria-label="'Ações da cobrança de ' + invoice.client_nome + ' · ' + formatCurrency(invoice.valor)">
          <q-tooltip>Nota fiscal ou cancelamento</q-tooltip>
          <q-menu auto-close anchor="bottom right" self="top right">
            <q-list>
              <q-item clickable @click="$emit('action',invoice, 'note')">
                <q-item-section avatar><q-icon name="description" /></q-item-section>
                <q-item-section>Nota fiscal</q-item-section>
              </q-item>
              <q-item clickable class="text-negative" @click="$emit('action',invoice, 'cancel')">
                <q-item-section avatar><q-icon name="block" /></q-item-section>
                <q-item-section>Cancelar cobrança</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-btn>
      </div>
    </article>
  </section>
  <KrivusInvoiceDetail ref="panel" :invoices="invoices" :status-options="statusOptions" :downloading="downloading"
    @pay="$emit('pay', $event)" @receipt="$emit('receipt', $event)" @action="(row, action) => $emit('action', row, action)" />
</template>

<script setup>
import { ref } from 'vue'
import KrivusInvoiceDetail from './KrivusInvoiceDetail.vue'
import SbBadge from 'src/components/common/SbBadge.vue'
import { formatDate, formatMonth, formatCurrency } from './billing'

const panel = ref(null)
defineProps({ invoices: Array, detail: Boolean, paying: Boolean, downloading: Number, statusOptions: Array })
defineEmits(['pay','receipt','action'])

function statusVariant(s) {
  return { pendente: 'amber', pago: 'green', atrasado: 'red', cancelado: 'slate' }[s] || 'slate'
}
</script>

<style scoped>
.inspect { display: block; border: 0; padding: 0; background: transparent; font: inherit; font-size: 13px; font-weight: 650; text-align: left; color: var(--kr-muted); cursor: pointer; }
.inspect.primary { color: var(--kr-wine); font-size: 14px; font-weight: 750; }
.inspect::after { position: absolute; content: ''; inset: 0; }
.inspect:hover, .inspect:focus-visible { color: var(--kr-wine); text-decoration: underline; }
.records article a, .actions { position: relative; z-index: 1; }
.records article { position: relative; display: grid; grid-template-columns: 1.4fr 1fr .8fr 200px; gap: 16px; align-items: center; padding: 18px 22px; overflow-wrap: anywhere; transition: background .18s; }
.records article:hover, .records article:focus-within { background: #f5f7fa; }
.records article + article { border-top: 1px solid var(--kr-line); }
.records article a { color: var(--kr-wine); font-weight: 750; text-decoration: none; }
.records article a:hover { text-decoration: underline; }
.records article b { font-variant-numeric: tabular-nums; }
small { display: block; margin-top: 5px; }
.actions { display:flex; align-items:center; flex-wrap:wrap; justify-content:flex-end; gap:6px; }
small { color: var(--kr-muted); font-size: 13px; }
.records .q-btn { min-height: 44px; padding-inline: 8px; }
@media (max-width: 820px) {
  .records article { grid-template-columns: repeat(2,minmax(0, 1fr)); padding: 14px; gap: 12px; }
  .records .q-btn { padding-inline: 4px; }
}
@media (max-width: 480px) {
  .records article { grid-template-columns: minmax(0,1fr) auto; }
  .records article > :first-child, .records .actions { grid-column: 1/-1; }
  .records article > :nth-child(3) { text-align: right; max-width: 126px; }
  .records .actions { justify-self: stretch; }
  .actions .q-btn.q-btn--round { flex: 0 0 46px; border-radius: 12px; }
  .actions .q-btn { flex: auto; background: #f3f7f8; }
}
@media (prefers-reduced-motion: reduce) { .records article { transition: none; } }
</style>
