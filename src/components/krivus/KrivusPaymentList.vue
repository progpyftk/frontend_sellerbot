<template>
  <section aria-label="Pagamentos por cliente">
    <div class="tools">
      <h2>Pagamentos <span aria-live="polite">{{ rows.length }}</span></h2>
      <q-input v-model="search" outlined dense clearable label="Buscar cliente" type="search">
        <template #prepend><q-icon name="search" size="19px" /></template>
      </q-input>
      <q-select v-model="filter" dense outlined label="Saldo" emit-value map-options :options="filters" />
    </div>
    <div class="kr-surface payments" v-if="rows.length">
      <div class="row-grid caption" aria-hidden="true">
        <span>Cliente</span><span>Último pagamento</span><span>Vencimento em aberto</span><span>Saldo aberto</span>
      </div>
      <router-link v-for="row in rows" :key="row.slug" class="row-grid"
        :to="{ name: 'krivus-payments', params: { slug: row.slug } }">
        <span class="who">
          <span aria-hidden="true" class="avatar" :class="{ active: row.situacao === 'ativo' }">{{ row.nome.slice(0,2).toUpperCase() }}</span>
          <span><b>{{ row.nome }}</b><small>{{ row.situacao_label }}</small></span>
        </span>
        <span class="last">
          <small class="mobile-label">Último pagamento</small>
          <template v-if="row.latest">
            <b>{{ formatCurrency(row.latest.valor) }}</b><small>{{ formatDate(row.latest.data_pagamento) }}</small>
          </template>
          <small v-else>Sem recebimentos</small>
        </span>
        <span class="deadline" :class="{ late: row.overdue }">
          <template v-if="row.next">
            <q-icon :name="row.overdue ? 'event_busy' : 'event'" size="17px" />
            {{ row.overdue ? 'Venceu' : 'Vence' }} em {{ formatDate(row.next.data_vencimento) }}
          </template>
          <template v-else-if="row.received"><q-icon name="check_circle_outline" size="17px" /> Em dia</template>
          <template v-else>{{ row.count ? 'Sem saldo em aberto' : 'Sem faturas' }}</template>
        </span>
        <span class="amount">
          <small class="mobile-label">Saldo aberto</small>
          <b>{{ formatCurrency(row.open) }}</b>
          <small v-if="row.overdue" class="late">{{ formatCurrency(row.overdue) }} em atraso</small>
        </span>
        <q-icon class="arrow" name="chevron_right" size="22px" />
      </router-link>
    </div>
    <div v-else class="kr-surface q-pa-lg text-center" role="status">
      {{ clients.length ? 'Nenhum cliente atende aos filtros.' : 'Nenhum cliente cadastrado.' }}
      <q-btn v-if="clients.length" no-caps flat color="primary" label="Limpar filtros" @click="search = ''; filter = 'all'" />
      <q-btn v-else no-caps flat color="primary" label="Ir à carteira" to="/krivus" />
    </div>
  </section>
</template>

<script setup>
import { computed, inject } from 'vue'
import { normalizeSearch } from 'src/utils/krivusVariables'
import { balance, formatCurrency, formatDate } from './billing'

const props = defineProps({ clients: Array, invoices: Array })
const { search, filter } = inject('krivus-payment-list')
const filters = [
  { label: 'Todos', value: 'all' },
  { label: 'Em atraso', value: 'overdue' },
  { label: 'Em aberto', value: 'open' },
  { label: 'Recebidos', value: 'received' },
  { label: 'Sem faturas', value: 'empty' },
]
const accounts = computed(() => {
  const byClient = new Map()
  for (const invoice of props.invoices) {
    if (!byClient.has(invoice.client_slug)) byClient.set(invoice.client_slug, [])
    byClient.get(invoice.client_slug).push(invoice)
  }
  return props.clients.map(client => {
    const invoices = byClient.get(client.slug) || []
    return { ...client, ...balance(invoices), count: invoices.length }
  }).sort((a,b) => b.overdue - a.overdue || b.open - a.open || b.received - a.received ||
    Number(b.situacao === 'ativo') - Number(a.situacao === 'ativo') || a.nome.localeCompare(b.nome, 'pt-BR'))
})
const rows = computed(() => accounts.value.filter(row =>
  normalizeSearch(row.nome).includes(normalizeSearch(search.value)) &&
  (filter.value === 'all' || (filter.value === 'empty' ? !row.count : row[filter.value] > 0))))
</script>

<style scoped>
.tools { display: flex; align-items: center; gap: 12px; margin: 22px 0 14px; flex-wrap: wrap; }
.tools h2 { font-size: 20px; margin: 0 auto 0 0; line-height: 1.4; font-weight: 780; }
.tools h2 span { color: var(--kr-muted); font-size: 14px; margin-left: 5px; }
.tools .q-field { background: white; min-width: 0; width: 200px; border-radius: 11px; }
.payments { overflow: hidden; }
.row-grid { display: grid; grid-template-columns: minmax(0,1.3fr) 1fr 1.3fr 1fr 24px; gap: 18px; padding: 17px 22px; align-items: center; overflow-wrap: anywhere; }
.caption { font-size: 12px; font-weight: 700; background: #f8fafc; color: var(--kr-muted); padding-block: 13px; }
.caption span:last-child, .amount { text-align: right; }
a { color: inherit; text-decoration: none; border-top: 1px solid var(--kr-line); font-variant-numeric: tabular-nums; }
a:hover, a:focus-visible { background: #fff7fa; outline-offset: -3px; }
a:hover .arrow, a:focus-visible .arrow { transform: translateX(3px); color: var(--kr-wine); }
.who, .deadline { display: flex; align-items: center; gap: 10px; }
.who b { font-size: 16px; color: var(--kr-wine); }
.avatar { width: 42px; height: 42px; border-radius: 14px; display: grid; place-items: center; flex-shrink: 0; background: #f9e8ef; color: #92214e; font-weight: 800; }
.avatar.active { background: #d4f2ec; color: var(--kr-green); }
.deadline, small { font-size: 13px; color: var(--kr-muted); }
small { display: block; }
.deadline { gap: 5px; font-weight: 600; }
.late { color: var(--kr-wine); }
.arrow { color: #647a8b; }
.mobile-label { display: none; }
@media(max-width:1090px) {
  .row-grid { gap: 10px; padding-inline: 14px; }
}
@media(max-width:790px) {
  .tools h2 { width: 100%; }
  .tools .q-field { flex: 1 1 144px; }
  .tools .q-input { flex: 1.25 1 165px; }
  .row-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .caption { display: none; }
  .who { grid-column: 1 / -1; grid-row: 1; padding-right: 24px; }
  .arrow { grid-column: 2; grid-row: 1; justify-self: end; }
  .mobile-label { display: block; margin-bottom: 3px; }
  .deadline { grid-row: 3; grid-column: 1 / -1; border-top: 1px solid var(--kr-line); padding-top: 10px; }
  .amount, .last { align-self: start; }
  a:first-of-type { border-top: 0; }
}
@media(prefers-reduced-motion:no-preference) { .arrow, a { transition: transform .18s, background .18s; } }
</style>
