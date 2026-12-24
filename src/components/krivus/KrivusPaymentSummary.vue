<template>
  <section aria-label="Resumo financeiro" class="summary">
    <div class="balance">
      <svg aria-hidden="true" viewBox="0 0 310 150">
        <path v-for="i in 13" :key="i" :d="'M 8 158 Q 148 '+(116-i*10)+' 204 '+(83-i*5)+' T 322 '+(55-i*8)" />
      </svg>
      <div class="label"><q-icon name="account_balance_wallet" size="19px" /> Saldo em aberto</div>
      <strong>{{ formatCurrency(total.open) }}</strong>
      <button v-if="total.next" class="next" @click="$emit('focus', total.next.id)">
        <q-icon name="event" size="17px" />
        {{ total.overdue ? 'Venceu' : 'Vence' }} em {{ formatDate(total.next.data_vencimento) }}
        <q-icon name="arrow_forward" />
      </button>
      <div v-else class="next"><q-icon :name="total.received ? 'task_alt' : 'event_available'" size="18px" />
        {{ total.received ? 'Pagamentos em dia' : 'Sem cobranças em aberto' }}
      </div>
      <div v-if="periods.length" class="amounts">
        <button v-for="item in metrics" :key="item.status" :aria-pressed="status === item.status"
          :disabled="!item.amount" @click="$emit('filter', status === item.status ? null : item.status)">
          <span><i :class="item.status" />{{ item.label }}</span>
          <b>{{ formatCurrency(item.amount) }}</b>
        </button>
      </div>
      <button v-else class="first" @click="$emit('begin')">
        {{ Number(client.mensalidade) ? 'Simular mensalidade' : invoices.length ? 'Criar cobrança' : 'Criar primeira cobrança' }} <q-icon name="arrow_forward" />
      </button>
    </div>
    <div class="history kr-surface" v-if="periods.length">
      <div class="head">
        <h2>Por competência</h2>
        <div class="arrows">
          <q-btn flat round dense icon="chevron_left" aria-label="Meses anteriores" :disable="start <= first" @click="shift(-6)" />
          <q-btn flat round dense icon="chevron_right" aria-label="Meses seguintes" :disable="end >= last" @click="shift(6)" />
        </div>
      </div>
      <p>{{ formatMonth(start) }} – {{ formatMonth(end) }} · Selecione um mês</p>
      <div class="chart">
        <button v-for="bar in bars" :key="bar.period" :disabled="!bar.amount" :aria-pressed="month === bar.period"
          :aria-label="describe(bar)" @click="$emit('month', month === bar.period ? null : bar.period)">
          <span class="track">
            <span v-for="part in bar.parts" :key="part.status" :class="part.status" :style="{height: part.amount/peak*100+'%'}" />
          </span>
          {{ bar.label }}
          <q-tooltip>{{ describe(bar) }}</q-tooltip>
        </button>
      </div>
      <div class="legend"><span v-for="item in metrics" :key="item.status"><i :class="item.status" />{{ item.label }}</span></div>
    </div>
    <div v-else class="history kr-surface terms">
      <h2>Condições de cobrança</h2>
      <dl>
        <div><dt>Mensalidade</dt><dd>{{ Number(client.mensalidade) ? formatCurrency(client.mensalidade) : 'Não definida' }}</dd></div>
        <div><dt>Vencimento</dt><dd>{{ Number(client.mensalidade) && client.dia_vencimento ? 'Dia ' + client.dia_vencimento + ' do mês seguinte' : 'A definir' }}</dd></div>
        <div><dt>Início do contrato</dt><dd>{{ client.data_inicio ? formatDate(client.data_inicio) : 'Não informado' }}</dd></div>
      </dl>
      <p>{{ invoices.length ? 'Faturas canceladas ficam fora dos totais.' : 'O gráfico mensal aparecerá após a primeira cobrança.' }}</p>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { balance, formatCurrency, formatDate, formatMonth } from './billing'
import { datesFromToday } from './journey'

const props = defineProps({ client: Object, invoices: Array, month: String, status: String })
defineEmits(['month','focus','filter','begin'])
const total = computed(() => balance(props.invoices))
function breakdown(values) {
  return [
    { label: 'Recebido', status: 'pago', amount: values.received },
    { label: 'A vencer', status: 'pendente', amount: values.pending },
    { label: 'Em atraso', status: 'atrasado', amount: values.overdue },
  ]
}
const metrics = computed(() => breakdown(total.value))
const periods = computed(() => props.invoices.filter(i => i.status !== 'cancelado').map(i => i.competencia.slice(0,7)).sort())
const first = computed(() => periods.value[0])
const last = computed(() => periods.value.at(-1))
const current = datesFromToday()[0].value.slice(0,7)
const end = ref(current)
function offset(period, months) {
  const date = new Date(period + '-01T12:00:00Z')
  date.setUTCMonth(date.getUTCMonth() + months)
  return date.toISOString().slice(0,7)
}
const start = computed(() => offset(end.value, -5))
watch(last, value => {
  end.value = value && (value > current || value < offset(current, -5)) ? value : current
}, { immediate: true })
watch(() => props.month, value => {
  if (value && /^\d{4}-\d{2}$/.test(value) && value >= first.value && value <= last.value &&
      (value < start.value || value > end.value)) end.value = value
})
function shift(count) {
  const target = offset(end.value, count)
  end.value = count > 0 && target > last.value ? last.value : target
}
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
const bars = computed(() => Array.from({length:6}, (_, index) => {
  const period = offset(start.value, index)
  const values = balance(props.invoices.filter(row => row.competencia.startsWith(period)))
  return { period, parts: breakdown(values), amount: values.open + values.received,
    label: monthName.format(new Date(period + '-01')).replace('.', '') }
}))
const peak = computed(() => Math.max(1, ...bars.value.map(b => b.amount)))
function describe(bar) {
  return [formatMonth(bar.period), ...bar.parts.filter(p => p.amount).map(p => p.label + ' ' + formatCurrency(p.amount))].join(' · ')
}
</script>

<style scoped>
.summary { display: grid; grid-template-columns: 1.08fr 1fr; gap: 18px; font-variant-numeric: tabular-nums; }
.balance, .history { min-width: 0; padding: 22px 24px; border-radius: 20px; }
.balance { color: white; background: linear-gradient(120deg,#0d2336 25%,#193f50); position: relative; overflow: hidden; display: flex; flex-direction: column; }
svg { width: 65%; position: absolute; right: -18px; top: -22px; fill: none; stroke: #7ee4cf; opacity: .24; pointer-events: none; }
button { color: inherit; background: none; border: 0; padding: 0; text-align: left; font: inherit; }
button:enabled { cursor: pointer; }
button:focus-visible { outline: 2px solid #d9709c; outline-offset: 3px; }
.label,.next,.head,.legend,.arrows,span { display: flex; align-items: center; gap: 7px; }
.label { font-weight: 650; color: #d7ecf2; }
strong { font-size: clamp(30px,3.4vw,47px); font-weight: 800; letter-spacing: -.05em; margin: 5px 0; line-height: 1.3; overflow-wrap: anywhere; }
.first { margin-top: auto; display: flex; gap: 12px; align-items: center; font-weight: 750; padding: 11px 15px; border-radius: 11px; background: #d5f3ec; color: #075d51; align-self: flex-start; }
.first:hover { background: white; }
.next { font-size: 13px; color: #d2e8ed; min-height: 35px; align-self: start; margin-bottom: 14px; }
button.next:hover { color: white; text-decoration: underline; }
.amounts { margin-top: auto; display: flex; flex-wrap: wrap; border-top: 1px solid #ffffff32; padding-top: 12px; gap: 8px 18px; }
.amounts button { padding: 4px 0; flex: auto; }
.amounts button:enabled:hover b,.amounts button[aria-pressed=true] b { text-decoration: underline; text-underline-offset: 5px; }
.amounts b { display: block; font-size: 17px; margin-top: 3px; letter-spacing: -.025em; }
.amounts span,.legend { font-size: 12px; font-weight: 600; }
.amounts span { color: #e0edf5; }
i:not(.q-icon) { display: inline-block; width: 8px; height: 8px; border-radius: 50%; }
.pago { background: #118572; }
.pendente { background: #de9c2f; }
.atrasado { background: #b33563; }
.balance .pago { background: #6fe0be; }
.balance .pendente { background: #ffcb78; }
.balance .atrasado { background: #ff96b6; }
.history { display: flex; flex-direction: column; }
.head { justify-content: space-between; }
.history h2 { font-size: 18px; line-height: 1.35; margin: 0; font-weight: 780; }
p,.legend,dt { font-size: 13px; color: var(--kr-muted); margin: 0; }
.chart { display: flex; flex: 1; min-height: 124px; margin: 9px 0 12px; }
.chart button { flex: 1; display: flex; flex-direction: column; align-items: center; font-size: 12px; gap: 5px; border-radius: 9px; text-transform: capitalize; padding: 6px; color: var(--kr-muted); font-weight: 650; }
.chart button:enabled:hover,.chart button[aria-pressed=true] { color: var(--kr-wine); background: #faedf3; }
.track { flex-direction: column-reverse; width: min(32px,86%); background: #eef3f6; border-radius: 6px; overflow: hidden; flex: 1; gap: 0; }
.track span { width: 100%; }
.legend { flex-wrap: wrap; justify-content: center; gap: 5px 15px; font-size: 12px; }
dl { margin: 8px 0 12px; }
dl div { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 5px; border-bottom: 1px solid var(--kr-line); padding: 10px 0; }
dd { font-weight: 750; margin: 0; }
@media(max-width:1050px) { .balance, .history { padding: 18px; } }
@media(max-width:820px) { .summary { grid-template-columns: minmax(0,1fr); gap: 12px; } }
@media(max-width:500px) {
  .amounts { display: grid; grid-template-columns: 1fr; gap: 0; padding-top: 6px; }
  .amounts button { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; min-height: 38px; }
  .amounts b { font-size: 15px; margin: 0; }
  .legend { gap: 4px 8px; }
  .chart { min-height: 102px; }
}
@media(prefers-reduced-motion:no-preference) {
  .track span { transition: height .35s ease; }
  .summary { animation: appear .32s ease-out; }
  @keyframes appear { from { opacity: 0; transform: translateY(5px); } }
}
</style>
